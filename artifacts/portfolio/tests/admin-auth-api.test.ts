import assert from "node:assert/strict";
import test from "node:test";
import {
  loginAdmin,
  logoutAdmin,
  restoreAdminSession,
  validateAdminLoginForm,
  type AdminUser,
} from "../src/lib/admin-auth-api.ts";
import { getAdminRouteDecision } from "../src/lib/admin-auth-state.ts";

const user: AdminUser = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin",
};

test("validates the login form without accepting empty or malformed values", () => {
  assert.deepEqual(validateAdminLoginForm("", ""), {
    email: "Enter a valid email address.",
    password: "Enter your password.",
  });
  assert.deepEqual(validateAdminLoginForm("not-an-email", "secret"), {
    email: "Enter a valid email address.",
  });
  assert.deepEqual(validateAdminLoginForm("admin@example.com", "secret"), {});
});

test("restores an authenticated session with cookie credentials", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const restored = await restoreAdminSession(
    "https://api.example.test/",
    async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({ user }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  );
  assert.equal(restored?.id, user.id);
  assert.equal(requestUrl, "https://api.example.test/api/admin/auth/me");
  assert.equal(requestInit?.credentials, "include");
});

test("treats a 401 session check as unauthenticated", async () => {
  const restored = await restoreAdminSession(
    "",
    async () => new Response(null, { status: 401 }),
  );
  assert.equal(restored, null);
});

test("sends login credentials without exposing the session token", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const signedIn = await loginAdmin(
    " admin@example.invalid ",
    "password-value",
    "",
    async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({ user }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  );
  assert.equal(signedIn.id, user.id);
  assert.equal(requestUrl, "/api/admin/auth/login");
  assert.equal(requestInit?.credentials, "include");
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    email: "admin@example.invalid",
    password: "password-value",
  });
});

test("surfaces API and network errors without returning response internals", async () => {
  await assert.rejects(
    loginAdmin(
      "admin@example.invalid",
      "wrong",
      "",
      async () =>
        new Response(JSON.stringify({ error: "Invalid email or password." }), {
          status: 401,
        }),
    ),
    /Invalid email or password/,
  );
  await assert.rejects(
    restoreAdminSession("", async () => {
      throw new TypeError("private network detail");
    }),
    /Unable to reach the admin service/,
  );
});

test("logout sends cookies and requires a successful API response", async () => {
  let requestInit: RequestInit | undefined;
  await logoutAdmin("", async (_input, init) => {
    requestInit = init;
    return new Response(null, { status: 204 });
  });
  assert.equal(requestInit?.method, "POST");
  assert.equal(requestInit?.credentials, "include");
});

test("protected route decisions redirect only unauthenticated sessions", () => {
  assert.equal(getAdminRouteDecision("loading"), "loading");
  assert.equal(getAdminRouteDecision("authenticated"), "render");
  assert.equal(getAdminRouteDecision("unauthenticated"), "redirect");
  assert.equal(getAdminRouteDecision("error"), "retry");
});
