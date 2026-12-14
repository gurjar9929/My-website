import { drizzle } from "drizzle-orm/node-postgres";
import { sql, type SQL } from "drizzle-orm";
import pg from "pg";
import * as schema from "./schema/index.ts";
import { DatabaseConfigurationError, validateDatabaseUrl } from "./config.ts";

const { Pool } = pg;

const databaseUrl = process.env.DATABASE_URL;

let configurationError: DatabaseConfigurationError | null = null;
let pool: pg.Pool | null = null;

try {
  validateDatabaseUrl(databaseUrl);
  try {
    pool = new Pool({
      connectionString: databaseUrl,
      connectionTimeoutMillis: 5_000,
    });
    pool.on("error", () => {
      process.emitWarning("Unexpected idle PostgreSQL client error");
    });
  } catch {
    configurationError = new DatabaseConfigurationError("invalid");
  }
} catch (error) {
  if (!(error instanceof DatabaseConfigurationError)) {
    throw error;
  }

  configurationError = error;
}

export { pool };
export const db = pool ? drizzle(pool, { schema }) : null;

export function requireDb() {
  if (!db) {
    throw configurationError ?? new DatabaseConfigurationError("missing");
  }

  return db;
}

export async function checkDatabaseConnection(
  execute: (query: SQL) => Promise<unknown> = (query) =>
    requireDb().execute(query),
): Promise<void> {
  await execute(sql`select 1`);
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export * from "./config.ts";
export * from "./schema/index.ts";
