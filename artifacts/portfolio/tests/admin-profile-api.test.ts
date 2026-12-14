import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchAdminProfile,
  saveAdminProfile,
  validateAdminProfileForm,
  type AdminProfileInput,
} from "../src/lib/admin-profile-api.ts";
import { fetchPublicProfile } from "../src/lib/public-content-api.ts";

const sampleInput: AdminProfileInput = {
  name: "Test User",
  professionalTitle: "Frontend Architect",
  profileImageMediaId: null,
  shortIntro: "Building reliable and accessible web interfaces.",
  aboutHeadingLine1: "Design first.",
  aboutHeadingLine2: "Code with care.",
  aboutDescription:
    "Detailed test description with enough characters for validation.",
  experienceYears: 5,
  stats: [{ label: "Projects", value: 12, icon: "check" }],
  expertise: ["React", "TypeScript"],
  resumeUrl: "https://example.invalid/cv.pdf",
  socialLinks: {
    github: "https://github.com/test",
    linkedin: null,
    twitter: null,
    website: null,
    instagram: null,
  },
  availabilityStatus: {
    isAvailable: true,
    label: "Open to work",
  },
  isPublished: true,
};

test("validateAdminProfileForm catches invalid fields and URLs", () => {
  const validErrors = validateAdminProfileForm(sampleInput);
  assert.deepEqual(validErrors, {});

  const invalidErrors = validateAdminProfileForm({
    ...sampleInput,
    name: "A",
    shortIntro: "Short",
    aboutDescription: "Too short",
    resumeUrl: "ftp://bad.example/cv.pdf",
    socialLinks: {
      ...sampleInput.socialLinks,
      github: "not-a-url",
    },
  });

  assert.ok(invalidErrors.name);
  assert.ok(invalidErrors.shortIntro);
  assert.ok(invalidErrors.aboutDescription);
  assert.ok(invalidErrors.resumeUrl);
  assert.ok(invalidErrors.socialGithub);
});

test("fetchAdminProfile and saveAdminProfile send credentials and parse responses", async () => {
  const nullProfile = await fetchAdminProfile(
    "https://portfolio.example",
    async (_url, init) => {
      assert.equal(init?.credentials, "include");
      return new Response(JSON.stringify({ profile: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  );
  assert.equal(nullProfile, null);

  const saved = await saveAdminProfile(
    sampleInput,
    "https://portfolio.example",
    async (url, init) => {
      assert.equal(String(url), "https://portfolio.example/api/admin/profile");
      assert.equal(init?.method, "PUT");
      assert.equal(init?.credentials, "include");
      return new Response(
        JSON.stringify({
          profile: {
            ...sampleInput,
            profileImage: null,
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  );
  assert.equal(saved.name, "Test User");
});

test("fetchPublicProfile handles null, valid profile, and malformed payloads", async () => {
  const empty = await fetchPublicProfile("", async () => {
    return new Response(JSON.stringify({ profile: null }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  assert.equal(empty, null);

  const valid = await fetchPublicProfile("", async () => {
    return new Response(
      JSON.stringify({
        profile: {
          name: "Test User",
          professionalTitle: "Frontend Architect",
          profileImageUrl: null,
          profileImageAlt: "Test User",
          shortIntro: "Building reliable and accessible web interfaces.",
          aboutHeadingLine1: "Design first.",
          aboutHeadingLine2: "Code with care.",
          aboutDescription:
            "Detailed test description with enough characters for validation.",
          experienceYears: 5,
          stats: [{ label: "Projects", value: 12, icon: "check" }],
          expertise: ["React"],
          resumeUrl: "https://example.invalid/cv.pdf",
          socialLinks: {
            github: "https://github.com/test",
            linkedin: null,
            twitter: null,
            website: null,
            instagram: null,
          },
          availabilityStatus: {
            isAvailable: true,
            label: "Open to work",
          },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  assert.equal(valid?.name, "Test User");

  await assert.rejects(
    fetchPublicProfile("", async () =>
      new Response(JSON.stringify({ profile: { name: "X" } }), { status: 200 }),
    ),
    /invalid profile/,
  );
});
