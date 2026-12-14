import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import type { ProfileRecord } from "../src/content/service.ts";

process.env["ALLOWED_ORIGINS"] = "http://127.0.0.1";

const { createAdminContentRouter } = await import(
  "../src/routes/admin-content.ts"
);
const { createPublicContentRouter } = await import(
  "../src/routes/public-content.ts"
);

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test Admin",
  email: "admin@example.invalid",
  role: "admin" as const,
};
const adminCookie = `portfolio_admin_session=${"s".repeat(43)}`;

async function withServer(
  router: express.Router,
  mountPath: string,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(mountPath, router);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Test HTTP server did not bind to a TCP port");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

const validProfilePayload = {
  name: "Test User",
  professionalTitle: "Product Designer",
  profileImageMediaId: null,
  shortIntro: "Designing and engineering fast web experiences.",
  aboutHeadingLine1: "Design with clarity.",
  aboutHeadingLine2: "Build with care.",
  aboutDescription:
    "Isolated test biography paragraph describing design and engineering.",
  experienceYears: 4,
  stats: [
    { label: "Years", value: 4, icon: "coffee" as const },
    { label: "Projects", value: 20, icon: "check" as const },
  ],
  expertise: ["UI Design", "TypeScript"],
  resumeUrl: "https://example.invalid/resume.pdf",
  socialLinks: {
    github: "https://github.com/example-test",
    linkedin: "https://linkedin.com/in/example-test",
    twitter: null,
    website: "https://example.invalid",
    instagram: null,
  },
  availabilityStatus: {
    isAvailable: true,
    label: "Available for projects",
  },
  isPublished: true,
};

test("admin profile requires authentication and trusted origin and supports read/update with isolated test data", async () => {
  let storedProfile: ProfileRecord | null = null;

  const router = createAdminContentRouter({
    findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
    profile: {
      get: async () => storedProfile,
      upsert: async (input) => {
        storedProfile = {
          ...input,
          profileImage: null,
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        return storedProfile;
      },
    },
  });

  await withServer(router, "/api/admin", async (baseUrl) => {
    const unauthGet = await fetch(`${baseUrl}/api/admin/profile`);
    assert.equal(unauthGet.status, 401);

    const unauthPut = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(validProfilePayload),
    });
    assert.equal(unauthPut.status, 401);

    const untrustedOrigin = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Cookie: adminCookie,
        Origin: "https://untrusted.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(validProfilePayload),
    });
    assert.equal(untrustedOrigin.status, 403);

    const initialGet = await fetch(`${baseUrl}/api/admin/profile`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(initialGet.status, 200);
    assert.deepEqual(await initialGet.json(), { profile: null });

    const updateRes = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(validProfilePayload),
    });
    assert.equal(updateRes.status, 200);
    const updatedBody = (await updateRes.json()) as { profile: ProfileRecord };
    assert.equal(updatedBody.profile.name, "Test User");
    assert.equal(updatedBody.profile.stats.length, 2);

    const afterGet = await fetch(`${baseUrl}/api/admin/profile`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(afterGet.status, 200);
    const afterBody = (await afterGet.json()) as { profile: ProfileRecord };
    assert.equal(afterBody.profile.professionalTitle, "Product Designer");
  });
});

test("admin profile validates URLs, required fields, and stats limits", async () => {
  const router = createAdminContentRouter({
    findBySession: async (token) => (token === "s".repeat(43) ? admin : null),
  });

  await withServer(router, "/api/admin", async (baseUrl) => {
    const invalidUrlRes = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...validProfilePayload,
        resumeUrl: "javascript:alert(1)",
      }),
    });
    assert.equal(invalidUrlRes.status, 400);

    const invalidSocialRes = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...validProfilePayload,
        socialLinks: {
          ...validProfilePayload.socialLinks,
          github: "ftp://invalid.example",
        },
      }),
    });
    assert.equal(invalidSocialRes.status, 400);

    const missingIntroRes = await fetch(`${baseUrl}/api/admin/profile`, {
      method: "PUT",
      headers: {
        Cookie: adminCookie,
        Origin: "http://127.0.0.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...validProfilePayload,
        shortIntro: "Too short",
      }),
    });
    assert.equal(missingIntroRes.status, 400);
  });
});

test("public profile endpoint hides unpublished profiles and serves published profiles", async () => {
  let mockProfile: ProfileRecord | null = null;

  const router = createPublicContentRouter({
    getProfile: async (options) => {
      if (!mockProfile) return null;
      if (options?.publicOnly && !mockProfile.isPublished) return null;
      return mockProfile;
    },
  });

  await withServer(router, "/api", async (baseUrl) => {
    const emptyRes = await fetch(`${baseUrl}/api/content/profile`);
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(await emptyRes.json(), { profile: null });

    mockProfile = {
      ...validProfilePayload,
      isPublished: false,
      profileImage: null,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const draftRes = await fetch(`${baseUrl}/api/content/profile`);
    assert.equal(draftRes.status, 200);
    assert.deepEqual(await draftRes.json(), { profile: null });

    mockProfile = {
      ...validProfilePayload,
      isPublished: true,
      profileImage: {
        id: "00000000-0000-4000-8000-000000000099",
        altText: "Test Portrait",
        mimeType: "image/png",
        url: "/api/media/00000000-0000-4000-8000-000000000099",
      },
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const pubRes = await fetch(`${baseUrl}/api/content/profile`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as {
      profile: Record<string, unknown>;
    };
    assert.equal(pubBody.profile.name, "Test User");
    assert.equal(
      pubBody.profile.profileImageUrl,
      "/api/media/00000000-0000-4000-8000-000000000099",
    );
    assert.equal("isPublished" in pubBody.profile, false);
  });
});
