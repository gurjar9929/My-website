import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import { createContactRouter } from "../src/routes/contact.ts";

const validSubmission = {
  fullName: "Ada Lovelace",
  email: "ADA@example.com",
  phone: "+1 555 123 4567",
  company: "Analytical Engines",
  service: "Portfolio Website",
  message: "I would like to discuss a new project.",
  honeypot: "",
};

async function withContactServer(
  dependencies: NonNullable<Parameters<typeof createContactRouter>[0]>,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use("/api", createContactRouter(dependencies));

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
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }
}

test("valid contact submission is persisted before returning success", async () => {
  let persisted: Record<string, unknown> | undefined;
  let notificationCount = 0;
  const events: string[] = [];

  await withContactServer(
    {
      persistInquiry: async (submission) => {
        persisted = submission;
        events.push("persist");
        return "created";
      },
      sendNotifications: async () => {
        notificationCount += 1;
        events.push("notify");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Your inquiry has been received.",
      });
    },
  );

  assert.equal(persisted?.email, "ada@example.com");
  assert.equal("honeypot" in (persisted ?? {}), false);
  assert.equal(notificationCount, 1);
  assert.deepEqual(events, ["persist", "notify"]);
});

test("invalid inputs and a filled honeypot are rejected without persistence", async () => {
  let persistCalls = 0;

  await withContactServer(
    {
      persistInquiry: async () => {
        persistCalls += 1;
        return "created";
      },
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      for (const body of [
        { ...validSubmission, email: "not-an-email" },
        { ...validSubmission, honeypot: "bot-filled" },
        { ...validSubmission, message: "short" },
      ]) {
        const response = await fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, "string");
      }
    },
  );

  assert.equal(persistCalls, 0);
});

test("duplicate submissions return success without sending another notification", async () => {
  let notificationCount = 0;

  await withContactServer(
    {
      persistInquiry: async () => "duplicate",
      sendNotifications: async () => {
        notificationCount += 1;
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        duplicate: true,
        message: "Your inquiry has already been received.",
      });
    },
  );

  assert.equal(notificationCount, 0);
});

test("database failures return a sanitized service error", async () => {
  await withContactServer(
    {
      persistInquiry: async () => {
        throw new Error("database URL secret-value");
      },
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });
      const body = await response.text();

      assert.equal(response.status, 503);
      assert.deepEqual(JSON.parse(body), {
        error: "Unable to save your message right now.",
      });
      assert.doesNotMatch(body, /secret-value|stack|DATABASE_URL/);
    },
  );
});

test("email failures do not report a persisted inquiry as failed", async () => {
  await withContactServer(
    {
      persistInquiry: async () => "created",
      sendNotifications: async () => {
        throw new Error("mock mail failure");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Your inquiry has been received.",
      });
    },
  );
});
