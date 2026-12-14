import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import pino from "pino";
import pinoHttp from "pino-http";
import { hashPassword, verifyPassword } from "../src/auth/password.ts";

process.env["ALLOWED_ORIGINS"] =
  "http://127.0.0.1,http://localhost:5000";

const { createAdminAuthRouter } = await import("../src/routes/admin-auth.ts");

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin" as const,
};

async function withAuthServer(
  dependencies: NonNullable<Parameters<typeof createAdminAuthRouter>[0]>,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.set("trust proxy", true);
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/admin/auth", createAdminAuthRouter(dependencies));

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Test HTTP server did not bind to a TCP port");
  }

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test("scrypt password hashes verify without storing plaintext", async () => {
  const encoded = await hashPassword("correct horse battery staple");
  assert.notEqual(encoded, "correct horse battery staple");
  assert.match(encoded, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  assert.equal(await verifyPassword("correct horse battery staple", encoded), true);
  assert.equal(await verifyPassword("wrong password", encoded), false);
  assert.equal(await verifyPassword("anything", "invalid"), false);
});

test("login issues an HttpOnly cookie and returns no session token", async () => {
  await withAuthServer(
    {
      authenticate: async () => admin,
      createSession: async () => ({
        token: "a".repeat(43),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5000",
        },
        body: JSON.stringify({
          email: admin.email,
          password: "correct horse battery staple",
        }),
      });

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { user: admin });
      assert.match(response.headers.get("set-cookie") ?? "", /HttpOnly/i);
      assert.match(response.headers.get("set-cookie") ?? "", /SameSite=Lax/i);
    },
  );
});

test("unauthenticated admin identity lookup is rejected", async () => {
  await withAuthServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/admin/auth/me`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
      error: "Authentication required.",
    });
  });
});

test("expired or revoked sessions cannot access admin identity", async () => {
  await withAuthServer(
    { findBySession: async () => null },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/auth/me`, {
        headers: { Cookie: `portfolio_admin_session=${"c".repeat(43)}` },
      });
      assert.equal(response.status, 401);
    },
  );
});

test("invalid credentials do not create a session", async () => {
  let createdSessions = 0;
  await withAuthServer(
    {
      authenticate: async () => null,
      createSession: async () => {
        createdSessions += 1;
        return { token: "a".repeat(43), expiresAt: new Date() };
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://127.0.0.1",
        },
        body: JSON.stringify({ email: admin.email, password: "wrong" }),
      });
      assert.equal(response.status, 401);
      assert.equal(createdSessions, 0);
    },
  );
});

test("login is rate-limited per client IP and rejects untrusted origins", async () => {
  let authenticateCalls = 0;
  await withAuthServer(
    {
      authenticate: async () => {
        authenticateCalls += 1;
        return null;
      },
    },
    async (baseUrl) => {
      const untrusted = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://untrusted.example",
        },
        body: JSON.stringify({ email: admin.email, password: "wrong" }),
      });
      assert.equal(untrusted.status, 403);
      assert.equal(authenticateCalls, 0);

      const wrongLocalPort = await fetch(
        `${baseUrl}/api/admin/auth/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://127.0.0.1:5000",
          },
          body: JSON.stringify({ email: admin.email, password: "wrong" }),
        },
      );
      assert.equal(wrongLocalPort.status, 403);
      assert.equal(authenticateCalls, 0);

      let response: Response | undefined;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        response = await fetch(`${baseUrl}/api/admin/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://127.0.0.1",
            "X-Forwarded-For": "192.0.2.77",
          },
          body: JSON.stringify({ email: admin.email, password: "wrong" }),
        });
      }
      assert.equal(response?.status, 429);
      assert.equal(authenticateCalls, 5);
    },
  );
});

test("password changes require an authenticated session and revoke sessions", async () => {
  let changedFor: string | undefined;
  await withAuthServer(
    {
      findBySession: async () => admin,
      changePassword: async (adminId, currentPassword, newPassword) => {
        changedFor =
          adminId === admin.id &&
          currentPassword === "current password" &&
          newPassword === "a new password with 12 chars"
            ? adminId
            : undefined;
        return Boolean(changedFor);
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/auth/password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://127.0.0.1",
          Cookie: `portfolio_admin_session=${"d".repeat(43)}`,
        },
        body: JSON.stringify({
          currentPassword: "current password",
          newPassword: "a new password with 12 chars",
        }),
      });
      assert.equal(response.status, 204);
      assert.equal(changedFor, admin.id);
      assert.match(response.headers.get("set-cookie") ?? "", /Expires=/i);
    },
  );
});

test("logout revokes the server session and clears the cookie", async () => {
  let revoked = false;
  await withAuthServer(
    {
      revokeSession: async (token) => {
        revoked = token === "b".repeat(43);
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/auth/logout`, {
        method: "POST",
        headers: {
          Origin: "http://127.0.0.1",
          Cookie: `portfolio_admin_session=${"b".repeat(43)}`,
        },
      });
      assert.equal(response.status, 204);
      assert.equal(revoked, true);
      assert.match(response.headers.get("set-cookie") ?? "", /Expires=/i);
    },
  );
});
