import assert from "node:assert/strict";
import test from "node:test";
import { checkDatabaseConnection } from "../src/index.ts";
import {
  articles,
  insertArticleSchema,
  updateArticleSchema,
} from "../src/schema/index.ts";

test("runs a read-only query through an injected mocked database executor", async () => {
  let executedQuery = "";

  await checkDatabaseConnection(async (query) => {
    executedQuery = JSON.stringify(query.queryChunks) ?? "";
  });

  assert.match(executedQuery.toLowerCase(), /select 1/);
});

test("propagates a mocked database connection failure", async () => {
  await assert.rejects(
    checkDatabaseConnection(async () => {
      throw new Error("mock connection refused");
    }),
    /mock connection refused/,
  );
});

test("validates Blog article fields and applies safe draft defaults", () => {
  const parsed = insertArticleSchema.parse({
    title: "Schema Test Article",
    slug: "schema-test-article",
  });

  assert.equal(parsed.status, "draft");
  assert.equal(parsed.excerpt, "");
  assert.equal(parsed.content, "");
  assert.deepEqual(parsed.tags, []);
  assert.equal(parsed.displayOrder, 0);
  assert.equal(articles.coverMediaId.name, "cover_media_id");
  assert.equal(
    updateArticleSchema.safeParse({ status: "unlisted" }).success,
    false,
  );
  assert.equal(
    updateArticleSchema.safeParse({ status: "archived" }).success,
    true,
  );
});
