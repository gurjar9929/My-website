import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import {
  buildAdminActivityItems,
  type AdminActivityRows,
} from "../src/content/activity-service.ts";

const { createAdminActivityRouter } = await import(
  "../src/routes/admin-activity.ts"
);

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin" as const,
};
const adminCookie = `portfolio_admin_session=${"s".repeat(43)}`;

async function withServer(
  router: express.Router,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/admin/activity", router);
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

test("activity builder emits only timestamped records in newest-first order", () => {
  const rows: AdminActivityRows = {
    inquiries: [
      {
        id: "inquiry-1",
        createdAt: new Date("2026-01-01T10:00:00.000Z"),
        updatedAt: new Date("2026-01-02T10:00:00.000Z"),
      },
    ],
    projects: [
      {
        id: "project-1",
        title: "Test project",
        createdAt: new Date("2026-01-02T09:00:00.000Z"),
        updatedAt: new Date("2026-01-02T09:00:00.000Z"),
      },
    ],
    services: [],
    skills: [],
    media: [
      {
        id: "media-1",
        createdAt: new Date("2026-01-03T10:00:00.000Z"),
      },
    ],
    profile: null,
  };

  const items = buildAdminActivityItems(rows);

  assert.deepEqual(
    items.map(({ kind }) => kind),
    ["media_uploaded", "inquiry_updated", "project_created", "inquiry_received"],
  );
  assert.equal(items.length, 4);
  assert.equal(buildAdminActivityItems(rows, 2).length, 2);
  assert.equal(buildAdminActivityItems({
    inquiries: [],
    projects: [],
    services: [],
    skills: [],
    media: [],
    profile: null,
  }).length, 0);
});

test("activity API is authenticated and read-only", async () => {
  const rows: AdminActivityRows = {
    inquiries: [],
    projects: [
      {
        id: "project-1",
        title: "Isolated project",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
    services: [],
    skills: [],
    media: [],
    profile: null,
  };
  const items = buildAdminActivityItems(rows);
  let listCalls = 0;
  const router = createAdminActivityRouter({
    findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
    list: async () => {
      listCalls += 1;
      return items;
    },
  });

  await withServer(router, async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/admin/activity`);
    assert.equal(unauthenticated.status, 401);
    assert.equal(listCalls, 0);

    const response = await fetch(`${baseUrl}/api/admin/activity`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual((await response.json()).items, items);
    assert.equal(listCalls, 1);

    const write = await fetch(`${baseUrl}/api/admin/activity`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal(write.status, 404);
    assert.equal(listCalls, 1);
  });
});

test("activity API reports a safe service error", async () => {
  const router = createAdminActivityRouter({
    findBySession: async () => admin,
    list: async () => {
      throw new Error("private database detail");
    },
  });

  await withServer(router, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/admin/activity`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "Recent activity is temporarily unavailable.",
    });
  });
});
