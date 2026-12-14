import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchPublicContent,
  isPublicProject,
} from "../src/lib/public-content-api.ts";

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
