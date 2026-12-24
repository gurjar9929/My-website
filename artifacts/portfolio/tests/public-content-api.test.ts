import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchPublicContent,
  isPublicProject,
  isPublicTestimonial,
} from "../src/lib/public-content-api.ts";
import { resolveTestimonials } from "../src/lib/testimonial-display.ts";

test("fetches validated published content from the public API", async () => {
  let requestedUrl = "";
  const projects = await fetchPublicContent(
    "projects",
    isPublicProject,
    "https://portfolio.example/",
    async (input) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({
          items: [
            {
              id: "project-1",
              title: "Portfolio",
              category: "Web",
              technologies: ["React"],
              thumbnailUrl: null,
              thumbnailAlt: "Portfolio project",
              liveUrl: null,
              sourceUrl: null,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  );

  assert.equal(
    requestedUrl,
    "https://portfolio.example/api/content/projects?pageSize=100",
  );
  assert.equal(projects[0]?.title, "Portfolio");
});

test("rejects unsuccessful and malformed public API responses", async () => {
  await assert.rejects(
    fetchPublicContent("projects", isPublicProject, "", async () =>
      new Response("{}", { status: 503 }),
    ),
    /temporarily unavailable/,
  );
  await assert.rejects(
    fetchPublicContent("projects", isPublicProject, "", async () =>
      new Response(JSON.stringify({ items: [{ id: "invalid" }] }), { status: 200 }),
    ),
    /invalid content/,
  );
});

test("fetches validated published testimonials and preserves the empty response", async () => {
  let requestedUrl = "";
  const items = await fetchPublicContent(
    "testimonials",
    isPublicTestimonial,
    "",
    async (input) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    },
  );

  assert.equal(requestedUrl, "/api/content/testimonials?pageSize=100");
  assert.deepEqual(items, []);
});

test("validates and maps published testimonials for the existing carousel", async () => {
  const items = await fetchPublicContent(
    "testimonials",
    isPublicTestimonial,
    "",
    async () =>
      new Response(
        JSON.stringify({
          items: [
            {
              id: "testimonial-1",
              clientName: "Test Client",
              designation: "Owner",
              company: "Test Company",
              reviewContent: "An isolated testimonial response for the carousel.",
              imageUrl: "/api/media/image-1",
              imageAlt: "Test Client",
              rating: 4,
              sortOrder: 2,
            },
          ],
        }),
        { status: 200 },
      ),
  );
  const displayed = resolveTestimonials(items, []);

  assert.deepEqual(displayed, [
    {
      id: "testimonial-1",
      quote: "An isolated testimonial response for the carousel.",
      name: "Test Client",
      role: "Owner, Test Company",
      initials: "TC",
      imageUrl: "/api/media/image-1",
      imageAlt: "Test Client",
      rating: 4,
    },
  ]);
});

test("rejects malformed public testimonials and keeps the existing fallback for empty data", () => {
  const fallback = [{
    id: "existing-fallback",
    quote: "Existing fallback copy",
    name: "Existing Client",
    role: "Client",
    initials: "EC",
    imageUrl: null,
    imageAlt: "Existing Client",
    rating: 5,
  }];
  const invalid = {
    id: "invalid",
    clientName: "X",
    designation: null,
    company: null,
    reviewContent: "short",
    imageUrl: null,
    imageAlt: "X",
    rating: 6,
    sortOrder: -1,
  };

  assert.equal(isPublicTestimonial(invalid), false);
  assert.equal(resolveTestimonials([], fallback), fallback);
  assert.equal(resolveTestimonials(null, fallback), fallback);
});
