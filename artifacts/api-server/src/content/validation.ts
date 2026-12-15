import { z } from "zod";
import {
  createArticleSchema,
  insertArticleSchema,
} from "@workspace/db";

export const contentIdSchema = z.string().uuid();

export const contentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  status: z
    .enum(["all", "published", "draft", "active", "inactive"])
    .default("all"),
  featured: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});

export const articleListQuerySchema = contentListQuerySchema.extend({
  status: z.enum(["all", "draft", "published", "archived"]).default("all"),
});

export function slugifyArticleTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");
}

export const articleCreateRequestSchema = createArticleSchema
  .transform((article) => ({
    ...article,
    slug: article.slug ?? slugifyArticleTitle(article.title),
  }))
  .pipe(insertArticleSchema)
  .superRefine((article, context) => {
    if (article.status !== "published") return;
    if (article.excerpt.trim().length < 10) {
      context.addIssue({
        code: "custom",
        path: ["excerpt"],
        message: "Published articles require an excerpt of at least 10 characters.",
      });
    }
    if (article.content.trim().length < 1) {
      context.addIssue({
        code: "custom",
        path: ["content"],
        message: "Published articles require content.",
      });
    }
    if (article.category.trim().length < 1) {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Published articles require a category.",
      });
    }
  });
