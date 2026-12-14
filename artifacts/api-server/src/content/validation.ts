import { z } from "zod";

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
