import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleBody, splitArticleParagraphs } from "../src/lib/article-body.ts";
import {
  fetchPublicArticle,
  fetchPublicArticles,
  PublicArticleNotFoundError,
  type PublicArticle,
  type PublicArticleSummary,
} from "../src/lib/public-articles-api.ts";
import {
  canonicalUrlForPath,
  createArticleMetadata,
  createBlogListingMetadata,
} from "../src/lib/public-article-seo.ts";

const summary: PublicArticleSummary = {
  id: "article-1",
  title: "Designing for the Web",
  slug: "designing-for-the-web",
  excerpt: "A published article excerpt.",
  coverImageUrl: "/media/cover.webp",
  coverImageAlt: "An abstract website design",
  category: "Design",
  tags: ["design", "web"],
  seoTitle: "Designing for the Web",
  seoDescription: "A search description.",
  publishedAt: "2026-12-01T00:00:00.000Z",
  displayOrder: 1,
};

const article: PublicArticle = {
  ...summary,
  content: "A paragraph of article text.",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

test("lists published article summaries with search, category, and pagination", async () => {
  let requestedUrl = "";
  let requestMethod = "";
  const result = await fetchPublicArticles(
    { page: 2, pageSize: 9, search: "design systems", category: "Design" },
    "https://portfolio.example/",
    async (input, init) => {
      requestedUrl = String(input);
      requestMethod = init?.method ?? "";
      return jsonResponse({
        items: [summary],
        pagination: { page: 2, pageSize: 9, total: 10, totalPages: 2 },
      });
    },
  );

  assert.equal(
    requestedUrl,
    "https://portfolio.example/api/content/articles?page=2&pageSize=9&search=design+systems&category=Design",
  );
  assert.equal(requestMethod, "GET");
  assert.equal(result.items[0]?.slug, summary.slug);
  assert.deepEqual(result.pagination, {
    page: 2,
    pageSize: 9,
    total: 10,
    totalPages: 2,
  });
});

test("does not request draft or archived content and rejects non-public fields", async () => {
  let requestedUrl = "";
  const result = await fetchPublicArticles(
    { page: 1, pageSize: 9, search: "", category: "" },
    "",
    async (input) => {
      requestedUrl = String(input);
      return jsonResponse({
        items: [summary],
        pagination: { page: 1, pageSize: 9, total: 1, totalPages: 1 },
      });
    },
  );
  assert.equal(
    requestedUrl,
    "/api/content/articles?page=1&pageSize=9&search=",
  );
  assert.equal("status" in result.items[0]!, false);

  await assert.rejects(
    fetchPublicArticles(
      { page: 1, pageSize: 9, search: "", category: "" },
      "",
      async () =>
        jsonResponse({
          items: [{ ...summary, status: "draft", content: "private body" }],
          pagination: { page: 1, pageSize: 9, total: 1, totalPages: 1 },
        }),
    ),
    /invalid article data/,
  );
});

test("loads published article details and maps unpublished slugs to not found", async () => {
  let requestedUrl = "";
  const loaded = await fetchPublicArticle(
    article.slug,
    "",
    async (input) => {
      requestedUrl = String(input);
      return jsonResponse({ article });
    },
  );
  assert.equal(
    requestedUrl,
    `/api/content/articles/${article.slug}`,
  );
  assert.equal(loaded.content, article.content);

  await assert.rejects(
    fetchPublicArticle(
      "unpublished-article",
      "",
      async () => jsonResponse({ error: "Not found." }, 404),
    ),
    PublicArticleNotFoundError,
  );
  let invalidSlugRequested = false;
  await assert.rejects(
    fetchPublicArticle("invalid%2Fslug", "", async () => {
      invalidSlugRequested = true;
      return jsonResponse({ article });
    }),
    PublicArticleNotFoundError,
  );
  assert.equal(invalidSlugRequested, false);
});

test("surfaces empty listings and API failures without fallback article data", async () => {
  const empty = await fetchPublicArticles(
    { page: 1, pageSize: 9, search: "", category: "" },
    "",
    async () =>
      jsonResponse({
        items: [],
        pagination: { page: 1, pageSize: 9, total: 0, totalPages: 0 },
      }),
  );
  assert.deepEqual(empty.items, []);
  assert.equal(empty.pagination.total, 0);

  await assert.rejects(
    fetchPublicArticles(
      { page: 1, pageSize: 9, search: "", category: "" },
      "",
      async () => jsonResponse({ error: "Unavailable." }, 503),
    ),
    /temporarily unavailable/,
  );
});

test("renders article body as escaped plain text with paragraph and line breaks", () => {
  const content = "<script>alert(1)</script>\ncontinued line\n\nA second paragraph.";
  assert.deepEqual(splitArticleParagraphs(content), [
    ["<script>alert(1)</script>", "continued line"],
    ["A second paragraph."],
  ]);
  const markup = renderToStaticMarkup(
    createElement(ArticleBody, { content }),
  );
  assert.match(markup, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(markup, /<br\/>/);
  assert.equal(markup.includes("<script>"), false);
  assert.equal((markup.match(/<p>/g) ?? []).length, 2);
});

test("builds canonical and SEO metadata from published article fields", () => {
  const canonical = canonicalUrlForPath(
    "https://portfolio.example",
    "/portfolio/",
    "/blog/designing-for-the-web",
  );
  assert.equal(
    canonical,
    "https://portfolio.example/portfolio/blog/designing-for-the-web",
  );
  const metadata = createArticleMetadata(article, canonical, "https://portfolio.example/media/cover.webp");
  assert.equal(metadata.title, "Designing for the Web | Rahul Gurjar");
  assert.equal(metadata.description, "A search description.");
  assert.equal(metadata.canonicalUrl, canonical);
  assert.equal(metadata.openGraphType, "article");
  assert.deepEqual(metadata.structuredData, {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: "A search description.",
    datePublished: "2026-12-01T00:00:00.000Z",
    mainEntityOfPage: canonical,
    image: ["https://portfolio.example/media/cover.webp"],
  });
  assert.equal(
    createBlogListingMetadata("https://portfolio.example/blog").openGraphType,
    "website",
  );
});
