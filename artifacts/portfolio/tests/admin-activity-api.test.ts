import assert from "node:assert/strict";
import test from "node:test";
import { fetchAdminActivity } from "../src/lib/admin-activity-api.ts";

const item = {
  id: "project:one:created",
  kind: "project_created",
  title: "Project created",
  detail: "Isolated project",
  occurredAt: "2026-01-01T00:00:00.000Z",
  href: "/admin/projects",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("fetchAdminActivity uses authenticated GET and validates activity data", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const result = await fetchAdminActivity(
    "https://api.example.invalid/",
    async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return jsonResponse({ items: [item] });
    },
  );

  assert.equal(requestUrl, "https://api.example.invalid/api/admin/activity");
  assert.equal(requestInit?.method, "GET");
  assert.equal(requestInit?.credentials, "include");
  assert.deepEqual(result, [item]);
});

test("fetchAdminActivity rejects service errors and malformed payloads", async () => {
  await assert.rejects(
    fetchAdminActivity("", async () =>
      jsonResponse({ error: "Activity unavailable." }, 503),
    ),
    /Activity unavailable/,
  );
  await assert.rejects(
    fetchAdminActivity("", async () => jsonResponse({ items: [{ ...item, href: "https://untrusted.invalid" }] })),
    /invalid activity data/,
  );
});

test("fetchAdminActivity reports network failures", async () => {
  await assert.rejects(
    fetchAdminActivity("", async () => {
      throw new Error("private transport detail");
    }),
    /Unable to reach the admin service/,
  );
});
