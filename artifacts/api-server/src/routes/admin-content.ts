import { Router, type IRouter, type Request, type Response } from "express";
import express from "express";
import { z } from "zod";
import {
  createRequireAdmin,
  requireTrustedAdminOrigin,
} from "./admin-auth.ts";
import {
  createMediaAsset,
  createArticle,
  createProject,
  createService,
  createSkill,
  createTestimonial,
  deleteProject,
  deleteArticle,
  deleteService,
  deleteSkill,
  deleteTestimonial,
  getMediaAsset,
  getArticle,
  getProfile,
  getProject,
  getService,
  getSkill,
  getTestimonial,
  listProjects,
  listArticles,
  listServices,
  listSkills,
  listTestimonials,
  updateProject,
  updateArticle,
  updateService,
  updateSkill,
  updateTestimonial,
  upsertProfile,
  type ContentListQuery,
  type ContentPage,
  type ArticleRecord,
  type ProfileRecord,
  type TestimonialRecord,
} from "../content/service.ts";
import {
  articleCreateRequestSchema,
  articleListQuerySchema,
  contentIdSchema,
  contentListQuerySchema,
} from "../content/validation.ts";
import {
  maxImageBytes,
  readStoredImage,
  removeStoredImage,
  storeImage,
  validateImageBuffer,
  type StoredImage,
} from "../media/storage.ts";
import {
  findAdminBySession,
  type AdminIdentity,
} from "../auth/service.ts";
import {
  insertArticleSchema,
  insertProjectSchema,
  insertServiceSchema,
  insertSkillSchema,
  insertTestimonialSchema,
  updateArticleSchema,
  updateProjectSchema,
  updateServiceSchema,
  updateSkillSchema,
  updateTestimonialSchema,
  upsertProfileSchema,
  type ProfileContentInput,
} from "@workspace/db";

type ResourceRepository<TCreate, TUpdate, TItem extends { id: string }> = {
  list: (query: ContentListQuery) => Promise<ContentPage<TItem>>;
  get: (id: string) => Promise<TItem | null>;
  create: (input: TCreate, adminId: string) => Promise<TItem>;
  update: (id: string, input: TUpdate) => Promise<TItem | null>;
  delete: (id: string) => Promise<boolean>;
};

type AdminContentDependencies = {
  findBySession: typeof findAdminBySession;
  projects: ResourceRepository<
    z.infer<typeof insertProjectSchema>,
    z.infer<typeof updateProjectSchema>,
    Awaited<ReturnType<typeof getProject>> & { id: string }
  >;
  services: ResourceRepository<
    z.infer<typeof insertServiceSchema>,
    z.infer<typeof updateServiceSchema>,
    NonNullable<Awaited<ReturnType<typeof getService>>>
  >;
  skills: ResourceRepository<
    z.infer<typeof insertSkillSchema>,
    z.infer<typeof updateSkillSchema>,
    NonNullable<Awaited<ReturnType<typeof getSkill>>>
  >;
  testimonials: ResourceRepository<
    z.infer<typeof insertTestimonialSchema>,
    z.infer<typeof updateTestimonialSchema>,
    TestimonialRecord
  >;
  articles: ResourceRepository<
    z.infer<typeof insertArticleSchema>,
    z.infer<typeof updateArticleSchema>,
    ArticleRecord
  >;
  profile: {
    get: () => Promise<ProfileRecord | null>;
    upsert: (input: ProfileContentInput, adminId: string) => Promise<ProfileRecord>;
  };
  uploadImage: typeof storeImage;
  removeImage: typeof removeStoredImage;
  createMedia: typeof createMediaAsset;
  getMedia: typeof getMediaAsset;
  readImage: typeof readStoredImage;
};

const projectListSchema = contentListQuerySchema.extend({
  status: z.enum(["all", "published", "draft"]).default("all"),
});
const activeListSchema = contentListQuerySchema.extend({
  status: z.enum(["all", "active", "inactive"]).default("all"),
});

const imageBodyParser = express.raw({
  type: ["image/jpeg", "image/png", "image/webp"],
  limit: maxImageBytes,
  inflate: false,
});

function isParserStatusError(
  error: unknown,
): error is Error & { status: number } {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  );
}

function safeDatabaseError(
  req: Request,
  res: Response,
  error: unknown,
  operation: string,
): void {
  const code =
    typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
      ? error.code
      : undefined;
  req.log.error(
    {
      errorName: error instanceof Error ? error.name : "UnknownError",
      ...(code ? { databaseCode: code } : {}),
    },
    operation,
  );

  if (code === "23505") {
    res.status(409).json({ error: "A record with that slug already exists." });
    return;
  }
  if (code === "23503") {
    res.status(400).json({ error: "One or more selected images are unavailable." });
    return;
  }
  if (code === "23514") {
    res.status(400).json({ error: "The submitted content is invalid." });
    return;
  }
  res.status(503).json({ error: "Content service is temporarily unavailable." });
}

function validateId(value: unknown): string | null {
  const parsed = contentIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function addCrudRoutes<TCreate extends z.ZodType, TUpdate extends z.ZodType, TItem extends { id: string }>(
  router: IRouter,
  path: string,
  createSchema: TCreate,
  updateSchema: TUpdate,
  listSchema:
    | typeof projectListSchema
    | typeof activeListSchema
    | typeof articleListQuerySchema,
  repository: ResourceRepository<z.infer<TCreate>, z.infer<TUpdate>, TItem>,
  requireAdmin: ReturnType<typeof createRequireAdmin>,
): void {
  router.get(`/${path}`, requireAdmin, async (req, res) => {
    const parsedQuery = listSchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({ error: "Invalid list filters." });
      return;
    }

    try {
      const result = await repository.list(parsedQuery.data);
      res.json(result);
    } catch (error) {
      safeDatabaseError(req, res, error, `Admin ${path} list failed`);
    }
  });

  router.post(
    `/${path}`,
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check the content fields.",
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
        return;
      }

      try {
        const admin = res.locals.adminUser as AdminIdentity;
        const item = await repository.create(parsed.data, admin.id);
        res.status(201).json({ item });
      } catch (error) {
        safeDatabaseError(req, res, error, `Admin ${path} create failed`);
      }
    },
  );

  router.get(`/${path}/:id`, requireAdmin, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid content ID." });
      return;
    }

    try {
      const item = await repository.get(id);
      if (!item) {
        res.status(404).json({ error: "Content not found." });
        return;
      }
      res.json({ item });
    } catch (error) {
      safeDatabaseError(req, res, error, `Admin ${path} read failed`);
    }
  });

  router.patch(
    `/${path}/:id`,
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid content ID." });
        return;
      }
      const parsed = updateSchema.safeParse(req.body);
      if (
        !parsed.success ||
        Object.keys(parsed.success ? parsed.data : {}).length === 0
      ) {
        res.status(400).json({ error: "Please provide valid fields to update." });
        return;
      }

      try {
        const item = await repository.update(id, parsed.data);
        if (!item) {
          res.status(404).json({ error: "Content not found." });
          return;
        }
        res.json({ item });
      } catch (error) {
        safeDatabaseError(req, res, error, `Admin ${path} update failed`);
      }
    },
  );

  router.delete(
    `/${path}/:id`,
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid content ID." });
        return;
      }

      try {
        const deleted = await repository.delete(id);
        if (!deleted) {
          res.status(404).json({ error: "Content not found." });
          return;
        }
        res.status(204).end();
      } catch (error) {
        safeDatabaseError(req, res, error, `Admin ${path} delete failed`);
      }
    },
  );
}

function imageBodyMiddleware(
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
): void {
  imageBodyParser(req, res, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }

    const status = isParserStatusError(error) ? error.status : 400;
    req.log.warn({ status }, "Admin image upload body rejected");
    res.status(status === 413 ? 413 : 400).json({
      error:
        status === 413
          ? "Image exceeds the 5 MB upload limit."
          : "Invalid image upload.",
    });
  });
}

function getDecodedHeader(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function cleanOriginalName(value: string | null): string {
  const leafName = (value ?? "uploaded-image")
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return leafName && leafName.length <= 255 ? leafName : "";
}

function sendImage(
  res: Response,
  image: Buffer,
  mimeType: string,
  isPublic: boolean,
): void {
  res
    .status(200)
    .set("Content-Type", mimeType)
    .set("X-Content-Type-Options", "nosniff")
    .set(
      "Cache-Control",
      isPublic ? "public, max-age=3600" : "private, no-store",
    )
    .send(image);
}

function isFileMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export function createAdminContentRouter(
  overrides: Partial<AdminContentDependencies> = {},
): IRouter {
  const dependencies: AdminContentDependencies = {
    findBySession: overrides.findBySession ?? findAdminBySession,
    projects: overrides.projects ?? {
      list: (query) => listProjects(query),
      get: (id) => getProject(id),
      create: (input) => createProject(input),
      update: (id, input) => updateProject(id, input),
      delete: deleteProject,
    },
    services: overrides.services ?? {
      list: (query) => listServices(query),
      get: getService,
      create: (input) => createService(input),
      update: updateService,
      delete: deleteService,
    },
    skills: overrides.skills ?? {
      list: (query) => listSkills(query),
      get: getSkill,
      create: (input) => createSkill(input),
      update: updateSkill,
      delete: deleteSkill,
    },
    testimonials: overrides.testimonials ?? {
      list: (query) => listTestimonials(query),
      get: getTestimonial,
      create: (input) => createTestimonial(input),
      update: updateTestimonial,
      delete: deleteTestimonial,
    },
    articles: overrides.articles ?? {
      list: (query) => listArticles(query),
      get: (id) => getArticle(id),
      create: (input) => createArticle(input),
      update: updateArticle,
      delete: deleteArticle,
    },
    profile: overrides.profile ?? {
      get: () => getProfile({ publicOnly: false }),
      upsert: (input, adminId) => upsertProfile(input, adminId),
    },
    uploadImage: overrides.uploadImage ?? storeImage,
    removeImage: overrides.removeImage ?? removeStoredImage,
    createMedia: overrides.createMedia ?? createMediaAsset,
    getMedia: overrides.getMedia ?? getMediaAsset,
    readImage: overrides.readImage ?? readStoredImage,
  };
  const router = Router();
  const requireAdmin = createRequireAdmin(dependencies.findBySession);

  addCrudRoutes(
    router,
    "projects",
    insertProjectSchema,
    updateProjectSchema,
    projectListSchema,
    dependencies.projects,
    requireAdmin,
  );
  addCrudRoutes(
    router,
    "services",
    insertServiceSchema,
    updateServiceSchema,
    activeListSchema,
    dependencies.services,
    requireAdmin,
  );
  addCrudRoutes(
    router,
    "skills",
    insertSkillSchema,
    updateSkillSchema,
    activeListSchema,
    dependencies.skills,
    requireAdmin,
  );
  addCrudRoutes(
    router,
    "testimonials",
    insertTestimonialSchema,
    updateTestimonialSchema,
    activeListSchema,
    dependencies.testimonials,
    requireAdmin,
  );
  addCrudRoutes(
    router,
    "articles",
    articleCreateRequestSchema,
    updateArticleSchema,
    articleListQuerySchema,
    dependencies.articles,
    requireAdmin,
  );

  router.get("/profile", requireAdmin, async (req, res) => {
    try {
      const profile = await dependencies.profile.get();
      res.json({ profile });
    } catch (error) {
      safeDatabaseError(req, res, error, "Admin profile read failed");
    }
  });

  router.put(
    "/profile",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const parsed = upsertProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check the profile fields.",
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
        return;
      }

      try {
        const admin = res.locals.adminUser as AdminIdentity;
        const profile = await dependencies.profile.upsert(parsed.data, admin.id);
        res.json({ profile });
      } catch (error) {
        safeDatabaseError(req, res, error, "Admin profile update failed");
      }
    },
  );

  router.post(
    "/media",
    requireTrustedAdminOrigin,
    requireAdmin,
    imageBodyMiddleware,
    async (req, res) => {
      const contentType = req.get("content-type")?.split(";")[0]?.trim() ?? "";
      const validated = validateImageBuffer(req.body, contentType);
      if (!validated) {
        res.status(415).json({
          error: "Upload a valid PNG, JPEG or WebP image up to 5 MB.",
        });
        return;
      }

      const originalName = cleanOriginalName(
        getDecodedHeader(req.get("x-file-name")),
      );
      const altTextValue = getDecodedHeader(req.get("x-image-alt"));
      if (!originalName || (altTextValue && altTextValue.length > 255)) {
        res.status(400).json({ error: "Invalid image metadata." });
        return;
      }

      let stored: StoredImage | null = null;
      try {
        stored = await dependencies.uploadImage(
          validated.buffer,
          validated.mimeType,
        );
        const admin = res.locals.adminUser as AdminIdentity;
        const asset = await dependencies.createMedia({
          id: stored.id,
          adminUserId: admin.id,
          originalName,
          fileName: stored.fileName,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          objectKey: stored.objectKey,
          altText: altTextValue?.trim() || null,
          storageProvider: stored.storageProvider,
          publicUrl: stored.publicUrl,
        });
        res.status(201).json({
          media: {
            id: asset.id,
            originalName: asset.originalName,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            altText: asset.altText,
            url: `/api/admin/media/${asset.id}`,
          },
        });
      } catch (error) {
        if (stored) {
          try {
            await dependencies.removeImage(stored.objectKey, stored.storageProvider);
          } catch (cleanupError) {
            req.log.error(
              {
                errorName:
                  cleanupError instanceof Error
                    ? cleanupError.name
                    : "UnknownError",
              },
              "Failed to clean up an unlinked image upload",
            );
          }
        }
        safeDatabaseError(req, res, error, "Admin image upload failed");
      }
    },
  );

  router.get("/media/:id", requireAdmin, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid media ID." });
      return;
    }

    try {
      const asset = await dependencies.getMedia(id);

      if (!asset) {
        res.status(404).json({ error: "Image not found." });
        return;
      }

      if (asset.storageProvider === "cloudinary") {
        res.redirect(302, asset.publicUrl);
        return;
      }

      const image = await dependencies.readImage(asset.objectKey);
      sendImage(res, image, asset.mimeType, false);
    } catch (error) {
      if (isFileMissing(error)) {
        res.status(404).json({ error: "Image not found." });
        return;
      }
      safeDatabaseError(req, res, error, "Admin image read failed");
    }
  });

  return router;
}

export default createAdminContentRouter();
