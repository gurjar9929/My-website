import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import {
  DatabaseConfigurationError,
  validateDatabaseUrl,
} from "../src/config.ts";

test("rejects a missing DATABASE_URL without exposing a connection string", () => {
  assert.throws(
    () => validateDatabaseUrl(undefined),
    (error: unknown) =>
      error instanceof DatabaseConfigurationError &&
      error.code === "missing" &&
      !error.message.includes("postgresql://"),
  );
});

test("rejects malformed, non-PostgreSQL, and invalid SSL configuration", () => {
  for (const value of [
    "not-a-url",
    "https://db.example.test/portfolio",
    "postgresql://db.example.test/portfolio?sslmode=unknown",
  ]) {
    assert.throws(
      () => validateDatabaseUrl(value),
      (error: unknown) =>
        error instanceof DatabaseConfigurationError && error.code === "invalid",
    );
  }
});

test("accepts local PostgreSQL and Neon URL formats with explicit SSL modes", () => {
  assert.doesNotThrow(() =>
    validateDatabaseUrl(
      "postgresql://localhost:5432/portfolio?sslmode=disable",
    ),
  );
  assert.doesNotThrow(() =>
    validateDatabaseUrl(
      "postgresql://ep-example.neon.tech/portfolio?sslmode=require",
    ),
  );
});

test("passes SSL modes through to node-postgres without connecting", async () => {
  const neonClient = new pg.Client({
    connectionString:
      "postgresql://ep-example.neon.tech/portfolio?sslmode=require",
  });
  const localClient = new pg.Client({
    connectionString:
      "postgresql://localhost:5432/portfolio?sslmode=disable",
  });

  try {
    assert.equal(typeof neonClient.connectionParameters.ssl, "object");
    assert.equal(localClient.connectionParameters.ssl, false);
  } finally {
    await Promise.all([neonClient.end(), localClient.end()]);
  }
});
