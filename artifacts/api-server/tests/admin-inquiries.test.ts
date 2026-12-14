import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import type {
  AdminInquiry,
  AdminInquiryStatus,
  InquiryListQuery,
} from "../src/inquiries/service.ts";

process.env["ALLOWED_ORIGINS"] = "http://127.0.0.1";

const { createAdminInquiriesRouter } = await import(
  "../src/routes/admin-inquiries.ts"
);
type Repository = NonNullable<
  Parameters<typeof createAdminInquiriesRouter>[0]
>["inquiries"];

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin" as const,
};
const inquiryId = "00000000-0000-4000-8000-000000000002";
const adminCookie = `portfolio_admin_session=${"s".repeat(43)}`;
const origin = "http://127.0.0.1";

function inquiry(
  overrides: Partial<AdminInquiry> = {},
): AdminInquiry {
  return {
    id: inquiryId,
    fullName: "Marie Curie",
    email: "marie@example.invalid",
    phone: "+1 555 0100",
    company: "Example Studio",
    service: "Portfolio website",
    message: "I would like to discuss a portfolio website project.",
    status: "new",
    followUpStatus: "pending",
    repliedAt: null,
    archivedAt: null,
    createdAt: new Date("2026-01-02T03:04:05.000Z"),
    updatedAt: new Date("2026-01-02T03:04:05.000Z"),
    ...overrides,
  };
}

function createRepository(): Repository {
  const rows = new Map([[inquiryId, inquiry()]]);
  const archivedStatuses = new Map<string, AdminInquiryStatus>();

  return {
    list: async (query: InquiryListQuery) => ({
      items: [...rows.values()],
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total: rows.size,
        totalPages: Math.ceil(rows.size / query.pageSize),
      },
    }),
    get: async (id) => rows.get(id) ?? null,
    stats: async () => ({
      total: rows.size,
      new: [...rows.values()].filter((item) => item.status === "new").length,
      read: [...rows.values()].filter((item) => item.status === "read").length,
      replied: [...rows.values()].filter((item) => item.status === "replied").length,
      archived: [...rows.values()].filter((item) => item.status === "archived").length,
    }),
    updateStatus: async (id, status) => {
      const current = rows.get(id);
      if (!current) return { kind: "not_found" };
      if (current.status === "archived") return { kind: "archived" };
      const updated = inquiry({
        ...current,
        status,
        repliedAt:
          status === "replied" ? new Date() : current.repliedAt,
        updatedAt: new Date(),
      });
      rows.set(id, updated);
      return { kind: "updated", item: updated };
    },
    archive: async (id) => {
      const current = rows.get(id);
      if (!current) return null;
      if (current.status !== "archived") {
        archivedStatuses.set(id, current.status);
        const archived = inquiry({
          ...current,
          status: "archived",
          archivedAt: new Date(),
          updatedAt: new Date(),
        });
        rows.set(id, archived);
        return archived;
      }
      return current;
    },
    restore: async (id) => {
      const current = rows.get(id);
      if (!current) return null;
      const restored = inquiry({
        ...current,
        status: archivedStatuses.get(id) ?? "new",
        archivedAt: null,
        updatedAt: new Date(),
      });
      rows.set(id, restored);
      archivedStatuses.delete(id);
      return restored;
    },
    delete: async (id) => rows.delete(id),
  };
}

async function withServer(
  router: express.Router,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/admin/inquiries", router);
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

test("inquiry list validates and forwards pagination, search, and status filters", async () => {
  const inquiries = createRepository();
  let receivedQuery: InquiryListQuery | undefined;
  inquiries.list = async (query) => {
    receivedQuery = query;
    return {
      items: [],
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
        totalPages: 0,
      },
    };
  };
  inquiries.stats = async () => ({
    total: 4,
    new: 1,
    read: 1,
    replied: 1,
    archived: 1,
  });

  await withServer(
    createAdminInquiriesRouter({
      findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
      inquiries,
    }),
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/admin/inquiries?page=2&pageSize=15&search=Marie%20Curie&status=read`,
        { headers: { Cookie: adminCookie } },
      );
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        items: [],
        pagination: { page: 2, pageSize: 15, total: 0, totalPages: 0 },
      });
      assert.deepEqual(receivedQuery, {
        page: 2,
        pageSize: 15,
        search: "Marie Curie",
        status: "read",
      });

      const stats = await fetch(`${baseUrl}/api/admin/inquiries/stats`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(stats.status, 200);
      assert.deepEqual((await stats.json()).stats, {
        total: 4,
        new: 1,
        read: 1,
        replied: 1,
        archived: 1,
      });

      const invalid = await fetch(
        `${baseUrl}/api/admin/inquiries?page=0&pageSize=100`,
        { headers: { Cookie: adminCookie } },
      );
      assert.equal(invalid.status, 400);
    },
  );
});

test("inquiry reads and mutations require an authenticated Admin and trusted origin", async () => {
  await withServer(
    createAdminInquiriesRouter({
      findBySession: async () => null,
      inquiries: createRepository(),
    }),
    async (baseUrl) => {
      for (const route of ["/", "/stats", `/${inquiryId}`]) {
        const response = await fetch(`${baseUrl}/api/admin/inquiries${route}`);
        assert.equal(response.status, 401);
      }

      const mutations: Array<{
        route: string;
        method: string;
        body?: string;
      }> = [
        {
          route: `/${inquiryId}/status`,
          method: "PATCH",
          body: JSON.stringify({ status: "read" }),
        },
        { route: `/${inquiryId}/archive`, method: "PATCH" },
        { route: `/${inquiryId}/restore`, method: "PATCH" },
        { route: `/${inquiryId}`, method: "DELETE" },
      ];
      for (const mutation of mutations) {
        const rejectedOrigin = await fetch(
          `${baseUrl}/api/admin/inquiries${mutation.route}`,
          {
            method: mutation.method,
            headers: {
              Cookie: adminCookie,
              ...(mutation.body
                ? { "Content-Type": "application/json" }
                : {}),
            },
            body: mutation.body,
          },
        );
        assert.equal(rejectedOrigin.status, 403);

        const unauthenticated = await fetch(
          `${baseUrl}/api/admin/inquiries${mutation.route}`,
          {
            method: mutation.method,
            headers: {
              Origin: origin,
              ...(mutation.body
                ? { "Content-Type": "application/json" }
                : {}),
            },
            body: mutation.body,
          },
        );
        assert.equal(unauthenticated.status, 401);
      }
    },
  );
});

test("Admin can view, update, archive, restore, and delete an isolated inquiry", async () => {
  const inquiries = createRepository();
  const headers = { Cookie: adminCookie, Origin: origin };
  await withServer(
    createAdminInquiriesRouter({
      findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
      inquiries,
    }),
    async (baseUrl) => {
      const detail = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}`,
        { headers: { Cookie: adminCookie } },
      );
      assert.equal(detail.status, 200);
      assert.equal((await detail.json()).item.message, inquiry().message);

      const invalidStatus = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}/status`,
        {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "waiting" }),
        },
      );
      assert.equal(invalidStatus.status, 400);

      const status = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}/status`,
        {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "replied" }),
        },
      );
      assert.equal(status.status, 200);
      assert.equal((await status.json()).item.status, "replied");

      const archived = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}/archive`,
        { method: "PATCH", headers },
      );
      assert.equal(archived.status, 200);
      assert.equal((await archived.json()).item.status, "archived");

      const statusWhileArchived = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}/status`,
        {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "read" }),
        },
      );
      assert.equal(statusWhileArchived.status, 409);

      const restored = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}/restore`,
        { method: "PATCH", headers },
      );
      assert.equal(restored.status, 200);
      assert.equal((await restored.json()).item.status, "replied");

      const deletion = await fetch(
        `${baseUrl}/api/admin/inquiries/${inquiryId}`,
        { method: "DELETE", headers },
      );
      assert.equal(deletion.status, 204);
      assert.equal(await inquiries.get(inquiryId), null);
    },
  );
});
