import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteAdminArticle,
  fetchAdminArticle,
  fetchAdminArticles,
  saveAdminArticle,
  slugifyArticleTitle,
  validateArticleForm,
  type AdminArticle,
  type ArticleFormValues,
  type ArticleInput,
} from "../src/lib/admin-articles-api.ts";

const article: AdminArticle = {
  id: "article-1",
  title: "A Test Article",
  slug: "a-test-article",
  excerpt: "An article excerpt with enough length.",
  content: "An article body.",
  coverMediaId: null,
  coverImage: null,
  category: "Engineering",
  tags: ["testing"],
  seoTitle: null,
  seoDescription: null,
  status: "draft",
  publishedAt: null,
  displayOrder: 0,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const form: ArticleFormValues = {
  title: "A Test Article",
  slug: "a-test-article",
  excerpt: "An article excerpt with enough length.",
  content: "An article body.",
  category: "Engineering",
  tags: "testing, writing",
  seoTitle: "",
  seoDescription: "",
  displayOrder: "0",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

test("fetches Admin articles with search, status filter, and pagination", async () => {
  let requestedUrl = "";
  let credentials = "";
  const result = await fetchAdminArticles(
    { page: 2, pageSize: 5, search: "systems design", status: "archived" },
    "https://portfolio.example/",
    async (input, init) => {
      requestedUrl = String(input);
      credentials = String(init?.credentials);
      return jsonResponse({
        items: [article],
        pagination: { page: 2, pageSize: 5, total: 8, totalPages: 2 },
      });
    },
  );

  assert.equal(
    requestedUrl,
    "https://portfolio.example/api/admin/articles?page=2&pageSize=5&search=systems+design&status=archived",
  );
  assert.equal(credentials, "include");
  assert.equal(result.items[0]?.id, article.id);
  assert.equal(result.pagination.totalPages, 2);
});

test("reads an article and saves create/update using their Admin endpoints", async () => {
  const requests: Array<{ url: string; method: string }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method ?? "GET",
    });
    return jsonResponse({ item: article }, init?.method === "POST" ? 201 : 200);
  };
  const payload: ArticleInput = {
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    content: article.content,
    category: article.category,
    tags: article.tags,
    coverMediaId: null,
    seoTitle: null,
    seoDescription: null,
    displayOrder: 0,
    status: "draft",
  };

  assert.equal((await fetchAdminArticle(article.id, "", fetcher)).id, article.id);
  await saveAdminArticle(null, payload, "", fetcher);
  await saveAdminArticle(article.id, payload, "", fetcher);

  assert.deepEqual(requests, [
    { url: "/api/admin/articles/article-1", method: "GET" },
    { url: "/api/admin/articles", method: "POST" },
    { url: "/api/admin/articles/article-1", method: "PATCH" },
  ]);
});

test("saves a draft and a published article with the requested status", async () => {
  const submittedStatuses: string[] = [];
  const fetcher: typeof fetch = async (_input, init) => {
    const payload = JSON.parse(String(init?.body)) as { status: string };
    submittedStatuses.push(payload.status);
    return jsonResponse(
      { item: { ...article, status: payload.status } },
      init?.method === "POST" ? 201 : 200,
    );
  };
  const baseInput: ArticleInput = {
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    content: article.content,
    category: article.category,
    tags: article.tags,
    coverMediaId: null,
    seoTitle: null,
    seoDescription: null,
    displayOrder: 0,
    status: "draft",
  };

  await saveAdminArticle(null, baseInput, "", fetcher);
  await saveAdminArticle(
    article.id,
    { ...baseInput, status: "published" },
    "",
    fetcher,
  );

  assert.deepEqual(submittedStatuses, ["draft", "published"]);
});

test("deletes an article and surfaces API errors with field validation details", async () => {
  let deleteMethod = "";
  await deleteAdminArticle(article.id, "", async (_input, init) => {
    deleteMethod = init?.method ?? "";
    return new Response(null, { status: 204 });
  });
  assert.equal(deleteMethod, "DELETE");

  await assert.rejects(
    saveAdminArticle(
      null,
      {
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        content: article.content,
        category: article.category,
        tags: article.tags,
        coverMediaId: null,
        seoTitle: null,
        seoDescription: null,
        displayOrder: 0,
        status: "draft",
      },
      "",
      async () =>
        jsonResponse(
          {
            error: "Please check the content fields.",
            details: [{ field: "slug", message: "Slug is already in use." }],
          },
          400,
        ),
    ),
    (error: unknown) => {
      assert.match(String(error), /Please check the content fields/);
      assert.deepEqual(
        error && typeof error === "object" && "fieldErrors" in error
          ? error.fieldErrors
          : undefined,
        { slug: "Slug is already in use." },
      );
      return true;
    },
  );
});

test("preserves an empty listing and reports loading request failures", async () => {
  const result = await fetchAdminArticles(
    { page: 1, search: "", status: "all" },
    "",
    async () =>
      jsonResponse({
        items: [],
        pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
      }),
  );
  assert.deepEqual(result.items, []);
  assert.equal(result.pagination.total, 0);

  await assert.rejects(
    fetchAdminArticles(
      { page: 1, search: "", status: "all" },
      "",
      async () => jsonResponse({ error: "Articles are temporarily unavailable." }, 503),
    ),
    /Articles are temporarily unavailable/,
  );
});

test("article form validates required draft fields and publication content", () => {
  assert.deepEqual(validateArticleForm(form, "draft"), {});
  assert.deepEqual(validateArticleForm(form, "published"), {});
  const errors = validateArticleForm(
    {
      ...form,
      title: " ",
      slug: "Bad Slug",
      excerpt: "short",
      content: " ",
      category: "",
      displayOrder: "-1.5",
    },
    "published",
  );
  assert.ok(errors.title);
  assert.ok(errors.slug);
  assert.ok(errors.excerpt);
  assert.ok(errors.content);
  assert.ok(errors.category);
  assert.ok(errors.displayOrder);
});

test("generates URL-safe slugs from article titles", () => {
  assert.equal(slugifyArticleTitle("  Café & Systems Design! "), "cafe-systems-design");
});

