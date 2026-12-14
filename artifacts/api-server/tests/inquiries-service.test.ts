import assert from "node:assert/strict";
import test from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  buildInquiryFilters,
  type InquiryListQuery,
} from "../src/inquiries/service.ts";

const dialect = new PgDialect();

function compileFilters(query: InquiryListQuery) {
  const filters = buildInquiryFilters(query);
  assert.ok(filters);
  return dialect.sqlToQuery(filters);
}

test("inquiry search uses bound, escaped case-insensitive matches across fields", () => {
  const query = compileFilters({
    page: 1,
    pageSize: 10,
    search: "M%_",
    status: "all",
  });

  assert.match(query.sql, /"full_name" ilike/i);
  assert.match(query.sql, /"email" ilike/i);
  assert.match(query.sql, /"service" ilike/i);
  assert.match(query.sql, /"message" ilike/i);
  assert.deepEqual(query.params, Array(4).fill("%M\\%\\_%"));
});

test("inquiry status filters distinguish active and archived records", () => {
  const newInquiries = compileFilters({
    page: 1,
    pageSize: 10,
    search: "",
    status: "new",
  });
  assert.match(newInquiries.sql, /"status" = \$1/i);
  assert.match(newInquiries.sql, /"archived_at" is null/i);
  assert.deepEqual(newInquiries.params, ["unread"]);

  const archived = compileFilters({
    page: 1,
    pageSize: 10,
    search: "",
    status: "archived",
  });
  assert.match(archived.sql, /"archived_at" is not null/i);
  assert.deepEqual(archived.params, ["archived"]);
});
