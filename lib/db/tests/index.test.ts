import assert from "node:assert/strict";
import test from "node:test";
import { checkDatabaseConnection } from "../src/index.ts";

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
