import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import type { ContentPage, ProjectRecord } from "../src/content/service.ts";
import { validateImageBuffer } from "../src/media/storage.ts";

process.env["ALLOWED_ORIGINS"] = "http://127.0.0.1";

const { createAdminContentRouter } = await import(
  "../src/routes/admin-content.ts"
);
const { createPublicContentRouter } = await import(
  "../src/routes/public-content.ts"
);

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin" as const,
};
const adminCookie = `portfolio_admin_session=${"s".repeat(43)}`;
const projectId = "00000000-0000-4000-8000-000000000002";

const project: ProjectRecord = {
  id: projectId,
  title: "Test Project",
  slug: "test-project",
  shortDescription: "A short project description",
  description: "A longer project description for tests.",
  category: "Web",
  technologies: ["React"],
  thumbnailMediaId: null,
  thumbnail: null,
  gallery: [],
  liveUrl: null,
  sourceUrl: null,
  featured: false,
  isPublished: true,
  sortOrder: 0,
  createdAt: new Date("2025-01-01T00:00:00.000Z"),
  updatedAt: new Date("2025-01-01T00:00:00.000Z"),
};

async function withServer(
  router: express.Router,
  mountPath: string,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(mountPath, router);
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

function emptyPage<T>(): ContentPage<T> {
  return {
    items: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  };
}

function adminOverrides() {
  let currentProject: ProjectRecord | null = project;
  const overrides: NonNullable<
    Parameters<typeof createAdminContentRouter>[0]
  > = {
    findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
    projects: {
      list: async () => ({
        items: currentProject ? [currentProject] : [],
        pagination: { page: 1, pageSize: 20, total: currentProject ? 1 : 0, totalPages: currentProject ? 1 : 0 },
      }),
      get: async (id) => (id === currentProject?.id ? currentProject : null),
      create: async () => project,
      update: async () => currentProject,
      delete: async (id) => {
        if (id !== currentProject?.id) return false;
        currentProject = null;
        return true;
      },
    },
  };
  return overrides;
}

test("admin content CRUD is authenticated and supports list, read, update and delete with mocks", async () => {
  await withServer(
    createAdminContentRouter(adminOverrides()),
    "/api/admin",
    async (baseUrl) => {
      const unauthorized = await fetch(`${baseUrl}/api/admin/projects`);
      assert.equal(unauthorized.status, 401);

      const headers = { Cookie: adminCookie };
      const create = await fetch(`${baseUrl}/api/admin/projects`, {
        method: "POST",
        headers: {
          ...headers,
          Origin: "http://127.0.0.1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Created project",
          slug: "created-project",
          shortDescription: "A short project description",
          description: "A longer project description for tests.",
          category: "Web",
        }),
      });
      assert.equal(create.status, 201);
      assert.equal((await create.json()).item.slug, "test-project");

      const list = await fetch(`${baseUrl}/api/admin/projects`, { headers });
      assert.equal(list.status, 200);
      assert.equal((await list.json()).items[0].slug, "test-project");

      const read = await fetch(`${baseUrl}/api/admin/projects/${projectId}`, {
        headers,
      });
      assert.equal(read.status, 200);
      assert.equal((await read.json()).item.id, projectId);

      const update = await fetch(`${baseUrl}/api/admin/projects/${projectId}`, {
        method: "PATCH",
        headers: {
          ...headers,
          Origin: "http://127.0.0.1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Updated project" }),
      });
      assert.equal(update.status, 200);

      const deletion = await fetch(`${baseUrl}/api/admin/projects/${projectId}`, {
        method: "DELETE",
        headers: { ...headers, Origin: "http://127.0.0.1" },
      });
      assert.equal(deletion.status, 204);
    },
  );
});

test("admin content rejects invalid fields and reports duplicate slugs safely", async () => {
  const overrides = adminOverrides();
  overrides.projects.create = async () => {
    throw Object.assign(new Error("duplicate slug"), { code: "23505" });
  };
  await withServer(
    createAdminContentRouter(overrides),
    "/api/admin",
    async (baseUrl) => {
      const commonHeaders = {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      };
      const invalid = await fetch(`${baseUrl}/api/admin/projects`, {
        method: "POST",
        headers: commonHeaders,
        body: JSON.stringify({ title: "x", slug: "Invalid Slug" }),
      });
      assert.equal(invalid.status, 400);

      const duplicate = await fetch(`${baseUrl}/api/admin/projects`, {
        method: "POST",
        headers: commonHeaders,
        body: JSON.stringify({
          title: "Valid title",
          slug: "valid-title",
          shortDescription: "A valid short description",
          description: "A valid description for this test project.",
          category: "Web",
        }),
      });
      assert.equal(duplicate.status, 409);
      assert.deepEqual(await duplicate.json(), {
        error: "A record with that slug already exists.",
      });

      const invalidImage = await fetch(`${baseUrl}/api/admin/media`, {
        method: "POST",
        headers: {
          Cookie: adminCookie,
          Origin: "http://127.0.0.1",
          "Content-Type": "image/png",
        },
        body: Buffer.from("not a PNG image"),
      });
      assert.equal(invalidImage.status, 415);
    },
  );
});

test("public project endpoint forces published-only queries", async () => {
  const draft: ProjectRecord = {
    ...project,
    id: "00000000-0000-4000-8000-000000000003",
    slug: "draft-project",
    isPublished: false,
  };
  let requestedStatus: string | undefined;
  let requestedPublicOnly = false;
  const router = createPublicContentRouter({
    listProjects: async (query, options) => {
      requestedStatus = query.status;
      requestedPublicOnly = options?.publicOnly ?? false;
      return {
        ...emptyPage<ProjectRecord>(),
        items: options?.publicOnly ? [project] : [project, draft],
        pagination: {
          page: 1,
          pageSize: 20,
          total: options?.publicOnly ? 1 : 2,
          totalPages: 1,
        },
      };
    },
  });
  await withServer(router, "/api", async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/content/projects?status=draft`,
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].slug, "test-project");
    assert.equal(body.items.some((item: { slug: string }) => item.slug === "draft-project"), false);
  });
  assert.equal(requestedStatus, "published");
  assert.equal(requestedPublicOnly, true);
});

test("public service and skill endpoints request active-only records", async () => {
  const requested: string[] = [];
  const router = createPublicContentRouter({
    listServices: async (query, publicOnly) => {
      requested.push(`services:${query.status}:${publicOnly}`);
      return emptyPage();
    },
    listSkills: async (query, options) => {
      requested.push(`skills:${query.status}:${options?.publicOnly}`);
      return emptyPage();
    },
  });
  await withServer(router, "/api", async (baseUrl) => {
    const servicesResponse = await fetch(`${baseUrl}/api/content/services`);
    const skillsResponse = await fetch(`${baseUrl}/api/content/skills`);
    assert.deepEqual((await servicesResponse.json()).items, []);
    assert.deepEqual((await skillsResponse.json()).items, []);
  });
  assert.deepEqual(requested, ["services:active:true", "skills:active:true"]);
});

test("image upload validation checks MIME signatures and rejects oversized data", () => {
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(validateImageBuffer(pngSignature, "image/png")?.mimeType, "image/png");
  assert.equal(validateImageBuffer(pngSignature, "image/jpeg"), null);
  assert.equal(
    validateImageBuffer(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png"),
    null,
  );
});
