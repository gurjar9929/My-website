import assert from "node:assert/strict";
import test from "node:test";
import {
  archiveAdminInquiry,
  deleteAdminInquiry,
  fetchAdminInquiries,
  fetchAdminInquiryStats,
  restoreAdminInquiry,
  updateAdminInquiryStatus,
} from "../src/lib/admin-inquiries-api.ts";

const inquiryId = "00000000-0000-4000-8000-000000000002";
const inquiry = {
  id: inquiryId,
  fullName: "Marie Curie",
  email: "marie@example.invalid",
  phone: "+1 555 0100",
  company: null,
  service: "Portfolio website",
  message: "I would like to discuss a portfolio website project.",
  status: "new",
  followUpStatus: "pending",
  repliedAt: null,
  archivedAt: null,
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: "2026-01-02T03:04:05.000Z",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("inquiry list sends pagination, search, status, and cookie credentials", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const result = await fetchAdminInquiries(
    { page: 2, search: "Marie Curie", status: "new" },
    "https://api.example.test/",
    async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return jsonResponse({
        items: [inquiry],
        pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
      });
    },
  );

  const url = new URL(requestUrl);
  assert.equal(url.pathname, "/api/admin/inquiries");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(url.searchParams.get("pageSize"), "10");
  assert.equal(url.searchParams.get("search"), "Marie Curie");
  assert.equal(url.searchParams.get("status"), "new");
  assert.equal(requestInit?.credentials, "include");
  assert.equal(result.items[0]?.email, inquiry.email);
  assert.equal(result.pagination.totalPages, 2);
});

test("inquiry dashboard statistics are validated from the API response", async () => {
  const stats = await fetchAdminInquiryStats(
    "",
    async (_input, init) => {
      assert.equal(init?.credentials, "include");
      return jsonResponse({
        stats: { total: 9, new: 2, read: 3, replied: 1, archived: 3 },
      });
    },
  );
  assert.deepEqual(stats, { total: 9, new: 2, read: 3, replied: 1, archived: 3 });
});

test("inquiry mutations use protected methods and handle 204 deletion", async () => {
  const calls: Array<{ url: string; method: string; body: BodyInit | null }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      body: init?.body ?? null,
    });
    assert.equal(init?.credentials, "include");
    if (init?.method === "DELETE") return new Response(null, { status: 204 });

    const status =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as { status: string }).status
        : calls[calls.length - 1]?.url.endsWith("/archive")
          ? "archived"
          : "replied";
    return jsonResponse({
      item: {
        ...inquiry,
        status,
        archivedAt:
          status === "archived" ? "2026-01-03T03:04:05.000Z" : null,
      },
    });
  };

  const updated = await updateAdminInquiryStatus(
    inquiryId,
    "replied",
    "",
    fetcher,
  );
  assert.equal(updated.status, "replied");
  assert.equal(
    (await archiveAdminInquiry(inquiryId, "", fetcher)).status,
    "archived",
  );
  assert.equal(
    (await restoreAdminInquiry(inquiryId, "", fetcher)).status,
    "replied",
  );
  await deleteAdminInquiry(inquiryId, "", fetcher);

  assert.deepEqual(
    calls.map((call) => call.method),
    ["PATCH", "PATCH", "PATCH", "DELETE"],
  );
  assert.equal(calls[0]?.url.endsWith(`/${inquiryId}/status`), true);
  assert.equal(calls[3]?.url.endsWith(`/${inquiryId}`), true);
});

test("inquiry API reports service errors and rejects malformed responses", async () => {
  await assert.rejects(
    fetchAdminInquiryStats(
      "",
      async () => jsonResponse({ error: "Authentication required." }, 401),
    ),
    /Authentication required/,
  );
  await assert.rejects(
    fetchAdminInquiries(
      { page: 1, search: "", status: "all" },
      "",
      async () => jsonResponse({ items: [], pagination: {} }),
    ),
    /invalid inquiry data/i,
  );
});
