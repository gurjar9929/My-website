import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteAdminContent,
  fetchAdminContent,
  saveAdminContent,
} from "../src/lib/admin-content-api.ts";

test("fetches paginated Admin Testimonials with search and status filters", async () => {
  let requestedUrl = "";
  const result = await fetchAdminContent(
    "testimonials",
    { page: 2, search: "client", status: "inactive", category: "" },
    "https://portfolio.example/",
    async (input) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({
          items: [{ id: "testimonial-1", clientName: "Test Client" }],
          pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
        }),
        { status: 200 },
      );
    },
  );

  assert.equal(
    requestedUrl,
    "https://portfolio.example/api/admin/testimonials?page=2&pageSize=10&search=client&status=inactive",
  );
  assert.equal(result.items[0]?.clientName, "Test Client");
  assert.equal(result.pagination.totalPages, 2);
});

test("saves and deletes Admin Testimonials through the authenticated content endpoints", async () => {
  const requests: Array<{ url: string; method: string }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method ?? "GET",
    });
    return init?.method === "DELETE"
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify({ item: { id: "testimonial-1" } }), {
          status: 200,
        });
  };

  await saveAdminContent(
    "testimonials",
    null,
    { clientName: "Test Client" },
    "",
    fetcher,
  );
  await saveAdminContent(
    "testimonials",
    "testimonial-1",
    { isVisible: false },
    "",
    fetcher,
  );
  await deleteAdminContent("testimonials", "testimonial-1", "", fetcher);

  assert.deepEqual(requests, [
    { url: "/api/admin/testimonials", method: "POST" },
    { url: "/api/admin/testimonials/testimonial-1", method: "PATCH" },
    { url: "/api/admin/testimonials/testimonial-1", method: "DELETE" },
  ]);
});

test("surfaces API errors when loading Admin Testimonials", async () => {
  await assert.rejects(
    fetchAdminContent(
      "testimonials",
      { page: 1, search: "", status: "all", category: "" },
      "",
      async () =>
        new Response(JSON.stringify({ error: "Content service is unavailable." }), {
          status: 503,
        }),
    ),
    /Content service is unavailable/,
  );
});
