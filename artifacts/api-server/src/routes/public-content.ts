import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import {
  getProfile,
  getPublicArticleBySlug,
  getPublicMediaAsset,
  listArticles,
  listProjects,
  listServices,
  listSkills,
  listTestimonials,
  type ArticleRecord,
  type ContentListQuery,
} from "../content/service.ts";
import {
  articleListQuerySchema,
  contentListQuerySchema,
} from "../content/validation.ts";
import { readStoredImage } from "../media/storage.ts";

type PublicContentDependencies = {
  getProfile: typeof getProfile;
  listProjects: typeof listProjects;
  listServices: typeof listServices;
  listSkills: typeof listSkills;
  listTestimonials: typeof listTestimonials;
  listArticles: typeof listArticles;
  getArticleBySlug: typeof getPublicArticleBySlug;
  getMedia: typeof getPublicMediaAsset;
  readImage: typeof readStoredImage;
};

function queryWithStatus(
  query: Omit<z.infer<typeof contentListQuerySchema>, "status">,
  status: ContentListQuery["status"],
): ContentListQuery {
  return { ...query, status };
}

function reportPublicError(
  req: Request,
  res: Response,
  error: unknown,
  operation: string,
): void {
  req.log.error(
    { errorName: error instanceof Error ? error.name : "UnknownError" },
    operation,
  );
  res.status(503).json({ error: "Portfolio content is temporarily unavailable." });
}

function validId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
}

function fileIsMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function sendPublicImage(
  res: Response,
  image: Buffer,
  mimeType: string,
): void {
  res
    .status(200)
    .set("Content-Type", mimeType)
    .set("X-Content-Type-Options", "nosniff")
    .set("Cache-Control", "public, max-age=3600")
    .send(image);
}

export function createPublicContentRouter(
  overrides: Partial<PublicContentDependencies> = {},
): IRouter {
  const dependencies: PublicContentDependencies = {
    getProfile: overrides.getProfile ?? getProfile,
    listProjects: overrides.listProjects ?? listProjects,
    listServices: overrides.listServices ?? listServices,
    listSkills: overrides.listSkills ?? listSkills,
    listTestimonials: overrides.listTestimonials ?? listTestimonials,
    listArticles: overrides.listArticles ?? listArticles,
    getArticleBySlug: overrides.getArticleBySlug ?? getPublicArticleBySlug,
    getMedia: overrides.getMedia ?? getPublicMediaAsset,
    readImage: overrides.readImage ?? readStoredImage,
  };
  const router = Router();

  router.get("/content/profile", async (req, res) => {
    try {
      const profile = await dependencies.getProfile({ publicOnly: true });
      if (
        !profile ||
        !profile.isPublished ||
        profile.name.trim().length < 2 ||
        profile.professionalTitle.trim().length < 2 ||
        profile.shortIntro.trim().length < 10 ||
        profile.aboutDescription.trim().length < 20
      ) {
        res.json({ profile: null });
        return;
      }

      res.json({
        profile: {
          name: profile.name,
          professionalTitle: profile.professionalTitle,
          profileImageUrl: profile.profileImage?.url ?? null,
          profileImageAlt: profile.profileImage?.altText ?? profile.name,
          shortIntro: profile.shortIntro,
          aboutHeadingLine1: profile.aboutHeadingLine1,
          aboutHeadingLine2: profile.aboutHeadingLine2,
          aboutDescription: profile.aboutDescription,
          experienceYears: profile.experienceYears,
          stats: profile.stats,
          expertise: profile.expertise,
          resumeUrl: profile.resumeUrl,
          socialLinks: profile.socialLinks,
          availabilityStatus: profile.availabilityStatus,
        },
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public profile read failed");
    }
  });

  router.get("/content/projects", async (req, res) => {
    const parsed = contentListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid project filters." });
      return;
    }

    try {
      const result = await dependencies.listProjects(
        queryWithStatus(parsed.data, "published"),
        { publicOnly: true },
      );
      res.json({
        items: result.items.map((project) => ({
          id: project.id,
          title: project.title,
          slug: project.slug,
          shortDescription: project.shortDescription,
          description: project.description,
          category: project.category,
          technologies: project.technologies,
          thumbnailUrl: project.thumbnail?.url ?? null,
          thumbnailAlt: project.thumbnail?.altText ?? project.title,
          gallery: project.gallery.map((image) => ({
            url: image.url,
            altText: image.altText,
          })),
          liveUrl: project.liveUrl,
          sourceUrl: project.sourceUrl,
          featured: project.featured,
          sortOrder: project.sortOrder,
        })),
        pagination: result.pagination,
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public project list failed");
    }
  });

  router.get("/content/services", async (req, res) => {
    const parsed = contentListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid service filters." });
      return;
    }

    try {
      const result = await dependencies.listServices(
        queryWithStatus(parsed.data, "active"),
        true,
      );
      res.json({
        items: result.items.map((service) => ({
          id: service.id,
          title: service.title,
          slug: service.slug,
          description: service.description,
          features: service.features,
          icon: service.icon,
          sortOrder: service.sortOrder,
        })),
        pagination: result.pagination,
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public service list failed");
    }
  });

  router.get("/content/skills", async (req, res) => {
    const parsed = contentListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid skill filters." });
      return;
    }

    try {
      const result = await dependencies.listSkills(
        queryWithStatus(parsed.data, "active"),
        { publicOnly: true },
      );
      res.json({
        items: result.items.map((skill) => ({
          id: skill.id,
          name: skill.name,
          category: skill.category,
          level: skill.level,
          icon: skill.icon,
          imageUrl: skill.image?.url ?? null,
          sortOrder: skill.sortOrder,
        })),
        pagination: result.pagination,
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public skill list failed");
    }
  });

  router.get("/content/testimonials", async (req, res) => {
    const parsed = contentListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid testimonial filters." });
      return;
    }

    try {
      const result = await dependencies.listTestimonials(
        queryWithStatus(parsed.data, "active"),
        { publicOnly: true },
      );
      res.json({
        items: result.items.map((testimonial) => ({
          id: testimonial.id,
          clientName: testimonial.clientName,
          designation: testimonial.designation,
          company: testimonial.company,
          reviewContent: testimonial.reviewContent,
          imageUrl: testimonial.image?.url ?? null,
          imageAlt: testimonial.image?.altText ?? testimonial.clientName,
          rating: testimonial.rating,
          sortOrder: testimonial.sortOrder,
        })),
        pagination: result.pagination,
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public testimonial list failed");
    }
  });

  router.get("/content/articles", async (req, res) => {
    const parsed = articleListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid article filters." });
      return;
    }

    try {
      const result = await dependencies.listArticles(
        queryWithStatus(parsed.data, "published"),
        { publicOnly: true },
      );
      res.json({
        items: result.items.map(publicArticleSummary),
        pagination: result.pagination,
      });
    } catch (error) {
      reportPublicError(req, res, error, "Public article list failed");
    }
  });

  router.get("/content/articles/:slug", async (req, res) => {
    const slug = req.params.slug;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
      res.status(400).json({ error: "Invalid article slug." });
      return;
    }

    try {
      const article = await dependencies.getArticleBySlug(slug);
      if (!article) {
        res.status(404).json({ error: "Article not found." });
        return;
      }
      res.json({ article: publicArticleDetail(article) });
    } catch (error) {
      reportPublicError(req, res, error, "Public article read failed");
    }
  });

  router.get("/media/:id", async (req, res) => {
    if (!validId(req.params.id)) {
      res.status(400).json({ error: "Invalid media ID." });
      return;
    }

    try {
      const asset = await dependencies.getMedia(req.params.id);

      if (!asset) {
        res.status(404).json({ error: "Image not found." });
        return;
      }

      if (asset.storageProvider === "cloudinary") {
        res.redirect(302, asset.publicUrl);
        return;
      }

      const image = await dependencies.readImage(asset.objectKey);
      sendPublicImage(res, image, asset.mimeType);
    } catch (error) {
      if (fileIsMissing(error)) {
        res.status(404).json({ error: "Image not found." });
        return;
      }
      reportPublicError(req, res, error, "Public image read failed");
    }
  });

  return router;
}

function publicArticleSummary(article: ArticleRecord) {
  return {
    id: article.id,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    coverImageUrl: article.coverImage?.url ?? null,
    coverImageAlt: article.coverImage?.altText ?? article.title,
    category: article.category,
    tags: article.tags,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    publishedAt: article.publishedAt,
    displayOrder: article.displayOrder,
  };
}

function publicArticleDetail(article: ArticleRecord) {
  return {
    ...publicArticleSummary(article),
    content: article.content,
  };
}

export default createPublicContentRouter();
