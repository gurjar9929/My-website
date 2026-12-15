import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import type {
  ContentListQuery,
  ContentPage,
  ArticleRecord,
  ProjectRecord,
  ServiceRecord,
  SkillRecord,
  TestimonialRecord,
} from "../src/content/service.ts";
import {
  isArticlePublishable,
  resolveArticlePublishedAt,
} from "../src/content/service.ts";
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
const serviceId = "00000000-0000-4000-8000-000000000003";
const skillId = "00000000-0000-4000-8000-000000000004";
const testimonialId = "00000000-0000-4000-8000-000000000005";
const articleId = "00000000-0000-4000-8000-000000000006";
const articleCoverId = "00000000-0000-4000-8000-000000000007";
const isolatedDate = new Date("2025-01-01T00:00:00.000Z");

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

const testimonial: TestimonialRecord = {
  id: testimonialId,
  clientName: "Isolated Test Client",
  designation: "Owner",
  company: "Test Company",
  reviewContent: "An isolated testimonial for automated route testing.",
  imageMediaId: null,
  image: null,
  rating: 5,
  isVisible: true,
  sortOrder: 0,
  createdAt: isolatedDate,
  updatedAt: isolatedDate,
};

const article: ArticleRecord = {
  id: articleId,
  title: "Isolated Article",
  slug: "isolated-article",
  excerpt: "An isolated article excerpt for tests.",
  content: "An isolated article body for automated route testing.",
  coverMediaId: articleCoverId,
  coverImage: {
    id: articleCoverId,
    altText: "Isolated article cover",
    mimeType: "image/png",
    url: `/api/media/${articleCoverId}`,
  },
  category: "Engineering",
  tags: ["testing"],
  seoTitle: null,
  seoDescription: null,
  status: "published",
  publishedAt: isolatedDate,
  displayOrder: 0,
  createdAt: isolatedDate,
  updatedAt: isolatedDate,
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

function contentPage<T>(
  items: T[],
  query: ContentListQuery,
): ContentPage<T> {
  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: items.length,
      totalPages: Math.ceil(items.length / query.pageSize),
    },
  };
}

function serviceOverrides() {
  let currentService: ServiceRecord | null = null;
  const overrides: NonNullable<
    Parameters<typeof createAdminContentRouter>[0]
  > = {
    findBySession: async (token) =>
      token === "s".repeat(43) ? admin : null,
    services: {
      list: async (query) =>
        contentPage(currentService ? [currentService] : [], query),
      get: async (id) =>
        currentService?.id === id ? currentService : null,
      create: async (input) => {
        currentService = {
          ...input,
          id: serviceId,
          createdAt: isolatedDate,
          updatedAt: isolatedDate,
        };
        return currentService;
      },
      update: async (id, input) => {
        if (currentService?.id !== id) return null;
        currentService = {
          ...currentService,
          ...input,
          updatedAt: new Date("2025-01-02T00:00:00.000Z"),
        };
        return currentService;
      },
      delete: async (id) => {
        if (currentService?.id !== id) return false;
        currentService = null;
        return true;
      },
    },
  };
  return overrides;
}

function skillOverrides() {
  let currentSkill: SkillRecord | null = null;
  const overrides: NonNullable<
    Parameters<typeof createAdminContentRouter>[0]
  > = {
    findBySession: async (token) =>
      token === "s".repeat(43) ? admin : null,
    skills: {
      list: async (query) =>
        contentPage(currentSkill ? [currentSkill] : [], query),
      get: async (id) =>
        currentSkill?.id === id ? currentSkill : null,
      create: async (input) => {
        currentSkill = {
          ...input,
          id: skillId,
          imageMediaId: input.imageMediaId ?? null,
          image: null,
          createdAt: isolatedDate,
          updatedAt: isolatedDate,
        };
        return currentSkill;
      },
      update: async (id, input) => {
        if (currentSkill?.id !== id) return null;
        currentSkill = {
          ...currentSkill,
          ...input,
          imageMediaId: input.imageMediaId ?? currentSkill.imageMediaId,
          updatedAt: new Date("2025-01-02T00:00:00.000Z"),
        };
        return currentSkill;
      },
      delete: async (id) => {
        if (currentSkill?.id !== id) return false;
        currentSkill = null;
        return true;
      },
    },
  };
  return overrides;
}

function testimonialOverrides() {
  let currentTestimonial: TestimonialRecord | null = null;
  const overrides: NonNullable<
    Parameters<typeof createAdminContentRouter>[0]
  > = {
    findBySession: async (token) =>
      token === "s".repeat(43) ? admin : null,
    testimonials: {
      list: async (query) =>
        contentPage(currentTestimonial ? [currentTestimonial] : [], query),
      get: async (id) =>
        currentTestimonial?.id === id ? currentTestimonial : null,
      create: async (input) => {
        currentTestimonial = {
          ...input,
          id: testimonialId,
          imageMediaId: input.imageMediaId ?? null,
          image: null,
          createdAt: isolatedDate,
          updatedAt: isolatedDate,
        };
        return currentTestimonial;
      },
      update: async (id, input) => {
        if (currentTestimonial?.id !== id) return null;
        currentTestimonial = {
          ...currentTestimonial,
          ...input,
          updatedAt: new Date("2025-01-02T00:00:00.000Z"),
        };
        return currentTestimonial;
      },
      delete: async (id) => {
        if (currentTestimonial?.id !== id) return false;
        currentTestimonial = null;
        return true;
      },
    },
  };
  return overrides;
}

function articleOverrides() {
  let currentArticle: ArticleRecord | null = null;
  let lastQuery: ContentListQuery | undefined;
  const overrides: NonNullable<
    Parameters<typeof createAdminContentRouter>[0]
  > = {
    findBySession: async (token) =>
      token === "s".repeat(43) ? admin : null,
    articles: {
      list: async (query) => {
        lastQuery = query;
        return contentPage(currentArticle ? [currentArticle] : [], query);
      },
      get: async (id) =>
        currentArticle?.id === id ? currentArticle : null,
      create: async (input) => {
        currentArticle = {
          ...input,
          id: articleId,
          coverMediaId: input.coverMediaId ?? null,
          coverImage: null,
          seoTitle: input.seoTitle ?? null,
          seoDescription: input.seoDescription ?? null,
          publishedAt:
            input.status === "published" ? isolatedDate : null,
          createdAt: isolatedDate,
          updatedAt: isolatedDate,
        };
        return currentArticle;
      },
      update: async (id, input) => {
        if (currentArticle?.id !== id) return null;
        const status = input.status ?? currentArticle.status;
        const next = { ...currentArticle, ...input, status };
        if (status === "published" && !isArticlePublishable(next)) {
          throw Object.assign(new Error("Article content is incomplete."), {
            code: "23514",
          });
        }
        currentArticle = {
          ...next,
          coverMediaId:
            input.coverMediaId === undefined
              ? currentArticle.coverMediaId
              : input.coverMediaId,
          seoTitle:
            input.seoTitle === undefined
              ? currentArticle.seoTitle
              : input.seoTitle,
          seoDescription:
            input.seoDescription === undefined
              ? currentArticle.seoDescription
              : input.seoDescription,
          publishedAt: resolveArticlePublishedAt(
            currentArticle.status,
            currentArticle.publishedAt,
            status,
            new Date("2025-01-02T00:00:00.000Z"),
          ),
          updatedAt: new Date("2025-01-02T00:00:00.000Z"),
        };
        return currentArticle;
      },
      delete: async (id) => {
        if (currentArticle?.id !== id) return false;
        currentArticle = null;
        return true;
      },
    },
  };
  return {
    overrides,
    get currentArticle() {
      return currentArticle;
    },
    get lastQuery() {
      return lastQuery;
    },
  };
}

async function assertAdminCrudFlow(options: {
  resource: "services" | "skills" | "testimonials";
  id: string;
  overrides: NonNullable<Parameters<typeof createAdminContentRouter>[0]>;
  payload: Record<string, unknown>;
  invalidPayload: Record<string, unknown>;
  invalidUpdate: Record<string, unknown>;
  updatePayload: Record<string, unknown>;
  field: string;
  updatedValue: string;
}): Promise<void> {
  await withServer(
    createAdminContentRouter(options.overrides),
    "/api/admin",
    async (baseUrl) => {
      const path = `${baseUrl}/api/admin/${options.resource}`;
      const collectionHeaders = { Cookie: adminCookie };
      const writeHeaders = {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      };

      const unauthenticatedList = await fetch(path);
      assert.equal(unauthenticatedList.status, 401);

      const unauthenticatedCreate = await fetch(path, {
        method: "POST",
        headers: {
          Origin: "http://127.0.0.1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(options.payload),
      });
      assert.equal(unauthenticatedCreate.status, 401);

      const untrustedCreate = await fetch(path, {
        method: "POST",
        headers: {
          Cookie: adminCookie,
          Origin: "https://untrusted.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(options.payload),
      });
      assert.equal(untrustedCreate.status, 403);

      const invalidCreate = await fetch(path, {
        method: "POST",
        headers: writeHeaders,
        body: JSON.stringify(options.invalidPayload),
      });
      assert.equal(invalidCreate.status, 400);

      const create = await fetch(path, {
        method: "POST",
        headers: writeHeaders,
        body: JSON.stringify(options.payload),
      });
      assert.equal(create.status, 201);
      assert.equal(
        (await create.json()).item[options.field],
        options.payload[options.field],
      );

      const list = await fetch(
        `${path}?page=1&pageSize=10&search=&status=all`,
        { headers: collectionHeaders },
      );
      assert.equal(list.status, 200);
      assert.equal((await list.json()).items.length, 1);

      const itemPath = `${path}/${options.id}`;
      const read = await fetch(itemPath, { headers: collectionHeaders });
      assert.equal(read.status, 200);

      const unauthenticatedUpdate = await fetch(itemPath, {
        method: "PATCH",
        headers: {
          Origin: "http://127.0.0.1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(options.updatePayload),
      });
      assert.equal(unauthenticatedUpdate.status, 401);

      const untrustedUpdate = await fetch(itemPath, {
        method: "PATCH",
        headers: {
          Cookie: adminCookie,
          Origin: "https://untrusted.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(options.updatePayload),
      });
      assert.equal(untrustedUpdate.status, 403);

      const invalidUpdate = await fetch(itemPath, {
        method: "PATCH",
        headers: writeHeaders,
        body: JSON.stringify(options.invalidUpdate),
      });
      assert.equal(invalidUpdate.status, 400);

      const update = await fetch(itemPath, {
        method: "PATCH",
        headers: writeHeaders,
        body: JSON.stringify(options.updatePayload),
      });
      assert.equal(update.status, 200);
      assert.equal(
        (await update.json()).item[options.field],
        options.updatedValue,
      );

      const unauthenticatedDelete = await fetch(itemPath, {
        method: "DELETE",
        headers: { Origin: "http://127.0.0.1" },
      });
      assert.equal(unauthenticatedDelete.status, 401);

      const untrustedDelete = await fetch(itemPath, {
        method: "DELETE",
        headers: {
          Cookie: adminCookie,
          Origin: "https://untrusted.example",
        },
      });
      assert.equal(untrustedDelete.status, 403);

      const deletion = await fetch(itemPath, {
        method: "DELETE",
        headers: {
          Cookie: adminCookie,
          Origin: "http://127.0.0.1",
        },
      });
      assert.equal(deletion.status, 204);

      const afterDelete = await fetch(
        `${path}?page=1&pageSize=10&search=&status=all`,
        { headers: collectionHeaders },
      );
      assert.deepEqual((await afterDelete.json()).items, []);
    },
  );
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

test("admin services CRUD enforces authentication, trusted origins, and validation", async () => {
  await assertAdminCrudFlow({
    resource: "services",
    id: serviceId,
    overrides: serviceOverrides(),
    payload: {
      title: "Isolated service",
      slug: "isolated-service",
      description: "An isolated service description for route testing.",
      features: ["Isolated feature"],
    },
    invalidPayload: {
      title: "x",
      slug: "Invalid Slug",
      description: "short",
    },
    invalidUpdate: { description: "short" },
    updatePayload: { title: "Updated isolated service" },
    field: "title",
    updatedValue: "Updated isolated service",
  });
});

test("admin skills CRUD enforces authentication, trusted origins, and validation", async () => {
  await assertAdminCrudFlow({
    resource: "skills",
    id: skillId,
    overrides: skillOverrides(),
    payload: {
      name: "Isolated skill",
      category: "Testing",
      level: 50,
    },
    invalidPayload: {
      name: "",
      category: "Testing",
      level: 101,
    },
    invalidUpdate: { level: 101 },
    updatePayload: { name: "Updated isolated skill" },
    field: "name",
    updatedValue: "Updated isolated skill",
  });
});

test("admin testimonials CRUD enforces authentication, trusted origins, and validation", async () => {
  await assertAdminCrudFlow({
    resource: "testimonials",
    id: testimonialId,
    overrides: testimonialOverrides(),
    payload: {
      clientName: "Isolated Test Client",
      designation: "Owner",
      company: "Test Company",
      reviewContent: "An isolated testimonial for automated route testing.",
      sortOrder: 0,
      isVisible: true,
    },
    invalidPayload: {
      clientName: "x",
      reviewContent: "short",
      rating: 6,
    },
    invalidUpdate: { reviewContent: "short", rating: 0 },
    updatePayload: { clientName: "Updated Test Client" },
    field: "clientName",
    updatedValue: "Updated Test Client",
  });
});

test("admin testimonials list parses search, pagination, and visibility filters", async () => {
  let receivedQuery: ContentListQuery | undefined;
  const overrides = testimonialOverrides();
  overrides.testimonials!.list = async (query) => {
    receivedQuery = query;
    return contentPage([testimonial], query);
  };
  await withServer(
    createAdminContentRouter(overrides),
    "/api/admin",
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/admin/testimonials?page=2&pageSize=5&search=client&status=inactive`,
        { headers: { Cookie: adminCookie } },
      );
      assert.equal(response.status, 200);
      assert.equal((await response.json()).items.length, 1);
    },
  );
  assert.equal(receivedQuery?.page, 2);
  assert.equal(receivedQuery?.pageSize, 5);
  assert.equal(receivedQuery?.search, "client");
  assert.equal(receivedQuery?.status, "inactive");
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

test("public testimonials endpoint requests active-only records and returns display fields", async () => {
  let requestedStatus: string | undefined;
  let requestedPublicOnly = false;
  const router = createPublicContentRouter({
    listTestimonials: async (query, options) => {
      requestedStatus = query.status;
      requestedPublicOnly = options?.publicOnly ?? false;
      return {
        ...emptyPage<TestimonialRecord>(),
        items: options?.publicOnly ? [testimonial] : [],
        pagination: {
          page: 1,
          pageSize: 20,
          total: options?.publicOnly ? 1 : 0,
          totalPages: options?.publicOnly ? 1 : 0,
        },
      };
    },
  });

  await withServer(router, "/api", async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/content/testimonials?status=inactive`,
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.items.length, 1);
    assert.deepEqual(body.items[0], {
      id: testimonialId,
      clientName: "Isolated Test Client",
      designation: "Owner",
      company: "Test Company",
      reviewContent: "An isolated testimonial for automated route testing.",
      imageUrl: null,
      imageAlt: "Isolated Test Client",
      rating: 5,
      sortOrder: 0,
    });
  });
  assert.equal(requestedStatus, "active");
  assert.equal(requestedPublicOnly, true);
});

test("admin article CRUD enforces auth and trusted origins, generates slugs, and preserves media references", async () => {
  const state = articleOverrides();
  let removeImageCalls = 0;
  state.overrides.removeImage = async () => {
    removeImageCalls += 1;
  };
  await withServer(
    createAdminContentRouter(state.overrides),
    "/api/admin",
    async (baseUrl) => {
      const path = `${baseUrl}/api/admin/articles`;
      const payload = {
        title: "Generated Article Title",
        excerpt: "An excerpt long enough for publication.",
        content: "Article content for isolated CRUD testing.",
        category: "Engineering",
        tags: ["testing"],
        coverMediaId: articleCoverId,
        displayOrder: 2,
      };
      const writeHeaders = {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      };

      assert.equal((await fetch(path)).status, 401);
      assert.equal(
        (await fetch(path, {
          method: "POST",
          headers: { Origin: "http://127.0.0.1", "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })).status,
        401,
      );
      assert.equal(
        (await fetch(path, {
          method: "POST",
          headers: {
            Cookie: adminCookie,
            Origin: "https://untrusted.example",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        })).status,
        403,
      );

      const create = await fetch(path, {
        method: "POST",
        headers: writeHeaders,
        body: JSON.stringify(payload),
      });
      assert.equal(create.status, 201);
      const created = (await create.json()).item;
      assert.equal(created.slug, "generated-article-title");
      assert.equal(created.coverMediaId, articleCoverId);
      assert.equal(created.status, "draft");

      const list = await fetch(
        `${path}?page=2&pageSize=5&search=guide&status=archived`,
        { headers: { Cookie: adminCookie } },
      );
      assert.equal(list.status, 200);
      assert.equal(state.lastQuery?.page, 2);
      assert.equal(state.lastQuery?.pageSize, 5);
      assert.equal(state.lastQuery?.search, "guide");
      assert.equal(state.lastQuery?.status, "archived");

      const itemPath = `${path}/${articleId}`;
      assert.equal(
        (await fetch(itemPath, { headers: { Cookie: adminCookie } })).status,
        200,
      );
      assert.equal(
        (await fetch(itemPath, {
          method: "PATCH",
          headers: {
            Cookie: adminCookie,
            Origin: "https://untrusted.example",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: "published" }),
        })).status,
        403,
      );

      const publish = await fetch(itemPath, {
        method: "PATCH",
        headers: writeHeaders,
        body: JSON.stringify({ status: "published" }),
      });
      assert.equal(publish.status, 200);
      const published = (await publish.json()).item;
      assert.equal(published.status, "published");
      assert.equal(
        published.publishedAt,
        new Date("2025-01-02T00:00:00.000Z").toISOString(),
      );

      const invalidTransition = await fetch(itemPath, {
        method: "PATCH",
        headers: writeHeaders,
        body: JSON.stringify({ excerpt: "" }),
      });
      assert.equal(invalidTransition.status, 400);

      const archive = await fetch(itemPath, {
        method: "PATCH",
        headers: writeHeaders,
        body: JSON.stringify({ status: "archived" }),
      });
      assert.equal(archive.status, 200);
      assert.equal((await archive.json()).item.publishedAt, null);

      const deletion = await fetch(itemPath, {
        method: "DELETE",
        headers: { Cookie: adminCookie, Origin: "http://127.0.0.1" },
      });
      assert.equal(deletion.status, 204);
      assert.equal(removeImageCalls, 0);
    },
  );
});

test("admin article creation validates publishable content and safely reports slug conflicts", async () => {
  const state = articleOverrides();
  let createCalls = 0;
  state.overrides.articles!.create = async () => {
    createCalls += 1;
    throw Object.assign(new Error("duplicate slug"), { code: "23505" });
  };
  await withServer(
    createAdminContentRouter(state.overrides),
    "/api/admin",
    async (baseUrl) => {
      const path = `${baseUrl}/api/admin/articles`;
      const headers = {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      };

      const incompletePublish = await fetch(path, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: "Incomplete article",
          status: "published",
        }),
      });
      assert.equal(incompletePublish.status, 400);
      assert.equal(createCalls, 0);

      const invalidSlug = await fetch(path, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: "Valid article title",
          slug: "Invalid Slug",
        }),
      });
      assert.equal(invalidSlug.status, 400);

      const duplicate = await fetch(path, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: "Valid article title",
          slug: "existing-article",
        }),
      });
      assert.equal(duplicate.status, 409);
      assert.deepEqual(await duplicate.json(), {
        error: "A record with that slug already exists.",
      });
      assert.equal(createCalls, 1);
    },
  );
});

test("public article endpoints expose published fields only and hide unavailable slugs", async () => {
  let receivedQuery: ContentListQuery | undefined;
  let requestedPublicOnly = false;
  const router = createPublicContentRouter({
    listArticles: async (query, options) => {
      receivedQuery = query;
      requestedPublicOnly = options?.publicOnly ?? false;
      return contentPage([article], query);
    },
    getArticleBySlug: async (slug) =>
      slug === article.slug ? article : null,
  });
  await withServer(router, "/api", async (baseUrl) => {
    const listing = await fetch(
      `${baseUrl}/api/content/articles?page=2&pageSize=4&status=draft`,
    );
    assert.equal(listing.status, 200);
    const listBody = await listing.json();
    assert.equal(listBody.items.length, 1);
    assert.equal(listBody.items[0].slug, article.slug);
    assert.equal(listBody.items[0].coverImageUrl, `/api/media/${articleCoverId}`);
    assert.equal("content" in listBody.items[0], false);
    assert.equal("status" in listBody.items[0], false);

    const detail = await fetch(
      `${baseUrl}/api/content/articles/${article.slug}`,
    );
    assert.equal(detail.status, 200);
    const detailBody = await detail.json();
    assert.equal(detailBody.article.content, article.content);
    assert.equal(detailBody.article.status, undefined);

    const unavailable = await fetch(
      `${baseUrl}/api/content/articles/unpublished-article`,
    );
    assert.equal(unavailable.status, 404);
    const invalidSlug = await fetch(
      `${baseUrl}/api/content/articles/Invalid-Slug`,
    );
    assert.equal(invalidSlug.status, 400);
  });
  assert.equal(receivedQuery?.page, 2);
  assert.equal(receivedQuery?.pageSize, 4);
  assert.equal(receivedQuery?.status, "published");
  assert.equal(requestedPublicOnly, true);
});

test("article publication requirements and published_at transitions are consistent", () => {
  assert.equal(isArticlePublishable(article), true);
  assert.equal(isArticlePublishable({ ...article, excerpt: "" }), false);
  assert.equal(
    resolveArticlePublishedAt("published", isolatedDate, "published"),
    isolatedDate,
  );
  assert.equal(
    resolveArticlePublishedAt("published", isolatedDate, "archived"),
    null,
  );
  const republishedAt = new Date("2025-01-03T00:00:00.000Z");
  assert.equal(
    resolveArticlePublishedAt("draft", null, "published", republishedAt),
    republishedAt,
  );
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
