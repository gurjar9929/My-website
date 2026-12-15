import { relations } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod";

export const adminRoleEnum = pgEnum("admin_role", ["admin", "editor"]);
export const inquiryStatusEnum = pgEnum("inquiry_status", [
  "unread",
  "read",
  "replied",
  "archived",
]);
export const followUpStatusEnum = pgEnum("follow_up_status", [
  "pending",
  "contacted",
  "completed",
]);
export const articleStatusEnum = pgEnum("article_status", [
  "draft",
  "published",
  "archived",
]);

export const adminUsers = pgTable(
  "admin_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: adminRoleEnum("role").default("editor").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("admin_users_email_unique").on(table.email),
    index("admin_users_active_idx").on(table.isActive),
  ],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("admin_sessions_token_hash_unique").on(table.tokenHash),
    index("admin_sessions_admin_idx").on(table.adminUserId),
    index("admin_sessions_expires_idx").on(table.expiresAt),
  ],
);

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    uploadedByAdminId: uuid("uploaded_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 127 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageProvider: varchar("storage_provider", { length: 32 }).default("local").notNull(),
    objectKey: text("object_key").notNull(),
    publicUrl: text("public_url").notNull(),
    altText: varchar("alt_text", { length: 255 }),
    width: integer("width"),
    height: integer("height"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("media_assets_object_key_unique").on(table.objectKey),
    index("media_assets_uploader_idx").on(table.uploadedByAdminId),
    index("media_assets_created_idx").on(table.createdAt),
    check("media_assets_size_positive", sql`${table.sizeBytes} > 0`),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull(),
    shortDescription: varchar("short_description", { length: 400 }).notNull().default(""),
    description: text("description").notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    technologies: text("technologies").array().default([]).notNull(),
    thumbnailMediaId: uuid("thumbnail_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    liveUrl: text("live_url"),
    sourceUrl: text("source_url"),
    featured: boolean("featured").default(false).notNull(),
    isPublished: boolean("is_published").default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("projects_slug_unique").on(table.slug),
    index("projects_published_idx").on(table.isPublished),
    index("projects_featured_idx").on(table.featured),
    index("projects_category_idx").on(table.category),
    index("projects_sort_idx").on(table.sortOrder),
  ],
);

export const projectGalleryImages = pgTable(
  "project_gallery_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    mediaAssetId: uuid("media_asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    altText: varchar("alt_text", { length: 255 }),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("project_gallery_project_media_unique").on(table.projectId, table.mediaAssetId),
    index("project_gallery_project_idx").on(table.projectId),
    index("project_gallery_sort_idx").on(table.projectId, table.sortOrder),
  ],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull(),
    description: text("description").notNull(),
    features: text("features").array().default([]).notNull(),
    icon: varchar("icon", { length: 80 }),
    pricingLabel: varchar("pricing_label", { length: 180 }),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("services_slug_unique").on(table.slug),
    index("services_active_idx").on(table.isActive),
    index("services_sort_idx").on(table.sortOrder),
  ],
);

export const skills = pgTable(
  "skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    level: integer("level").notNull(),
    icon: varchar("icon", { length: 80 }),
    imageMediaId: uuid("image_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("skills_active_idx").on(table.isActive),
    index("skills_category_idx").on(table.category),
    index("skills_sort_idx").on(table.sortOrder),
    check("skills_level_check", sql`${table.level} >= 0 and ${table.level} <= 100`),
  ],
);

export const testimonials = pgTable(
  "testimonials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientName: varchar("client_name", { length: 120 }).notNull(),
    designation: varchar("designation", { length: 120 }),
    company: varchar("company", { length: 180 }),
    reviewContent: text("review_content").notNull(),
    imageMediaId: uuid("image_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    rating: integer("rating").default(5).notNull(),
    isVisible: boolean("is_visible").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("testimonials_visible_idx").on(table.isVisible),
    index("testimonials_rating_idx").on(table.rating),
    index("testimonials_sort_idx").on(table.sortOrder),
    check("testimonials_rating_check", sql`${table.rating} >= 1 and ${table.rating} <= 5`),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull(),
    excerpt: varchar("excerpt", { length: 500 }).default("").notNull(),
    content: text("content").default("").notNull(),
    coverMediaId: uuid("cover_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    category: varchar("category", { length: 80 }).default("").notNull(),
    tags: text("tags").array().default([]).notNull(),
    seoTitle: varchar("seo_title", { length: 180 }),
    seoDescription: varchar("seo_description", { length: 320 }),
    status: articleStatusEnum("status").default("draft").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    displayOrder: integer("display_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("articles_slug_unique").on(table.slug),
    index("articles_status_idx").on(table.status),
    index("articles_display_order_idx").on(table.displayOrder),
    index("articles_published_at_idx").on(table.publishedAt),
    index("articles_category_idx").on(table.category),
    check("articles_display_order_check", sql`${table.displayOrder} >= 0`),
    check(
      "articles_published_at_status_check",
      sql`(${table.status} = 'published' and ${table.publishedAt} is not null) or (${table.status} <> 'published' and ${table.publishedAt} is null)`,
    ),
  ],
);

export const contactInquiries = pgTable(
  "contact_inquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 40 }).notNull(),
    company: varchar("company", { length: 180 }),
    service: varchar("service", { length: 180 }).notNull(),
    message: text("message").notNull(),
    status: inquiryStatusEnum("status").default("unread").notNull(),
    followUpStatus: followUpStatusEnum("follow_up_status").default("pending").notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("contact_inquiries_status_idx").on(table.status),
    index("contact_inquiries_follow_up_idx").on(table.followUpStatus),
    index("contact_inquiries_email_idx").on(table.email),
    index("contact_inquiries_created_idx").on(table.createdAt),
  ],
);

export const websiteSettings = pgTable(
  "website_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: varchar("key", { length: 120 }).notNull(),
    value: jsonb("value").$type<Record<string, unknown>>().notNull(),
    updatedByAdminId: uuid("updated_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("website_settings_key_unique").on(table.key),
    index("website_settings_updated_by_idx").on(table.updatedByAdminId),
  ],
);

export const adminUsersRelations = relations(adminUsers, ({ many }) => ({
  sessions: many(adminSessions),
  mediaAssets: many(mediaAssets),
  websiteSettings: many(websiteSettings),
}));

export const adminSessionsRelations = relations(adminSessions, ({ one }) => ({
  adminUser: one(adminUsers, {
    fields: [adminSessions.adminUserId],
    references: [adminUsers.id],
  }),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one, many }) => ({
  uploadedByAdmin: one(adminUsers, {
    fields: [mediaAssets.uploadedByAdminId],
    references: [adminUsers.id],
  }),
  projectThumbnails: many(projects),
  testimonialImages: many(testimonials),
  articleCovers: many(articles),
  projectGalleryImages: many(projectGalleryImages),
  skillImages: many(skills),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  thumbnail: one(mediaAssets, {
    fields: [projects.thumbnailMediaId],
    references: [mediaAssets.id],
  }),
  galleryImages: many(projectGalleryImages),
}));

export const projectGalleryImagesRelations = relations(projectGalleryImages, ({ one }) => ({
  project: one(projects, {
    fields: [projectGalleryImages.projectId],
    references: [projects.id],
  }),
  mediaAsset: one(mediaAssets, {
    fields: [projectGalleryImages.mediaAssetId],
    references: [mediaAssets.id],
  }),
}));

export const servicesRelations = relations(services, () => ({}));

export const skillsRelations = relations(skills, ({ one }) => ({
  image: one(mediaAssets, {
    fields: [skills.imageMediaId],
    references: [mediaAssets.id],
  }),
}));

export const testimonialsRelations = relations(testimonials, ({ one }) => ({
  image: one(mediaAssets, {
    fields: [testimonials.imageMediaId],
    references: [mediaAssets.id],
  }),
}));

export const articlesRelations = relations(articles, ({ one }) => ({
  coverImage: one(mediaAssets, {
    fields: [articles.coverMediaId],
    references: [mediaAssets.id],
  }),
}));

export const contactInquiriesRelations = relations(contactInquiries, () => ({}));

export const websiteSettingsRelations = relations(websiteSettings, ({ one }) => ({
  updatedByAdmin: one(adminUsers, {
    fields: [websiteSettings.updatedByAdminId],
    references: [adminUsers.id],
  }),
}));

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase letters, numbers and hyphens");
const httpUrlSchema = z.string().url().refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
}, "URL must use HTTP or HTTPS");
const uniqueMediaIdsSchema = z
  .array(z.string().uuid())
  .max(12)
  .refine((ids) => new Set(ids).size === ids.length, "Gallery images must be unique");

export const insertProjectSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: slugSchema,
  shortDescription: z.string().trim().min(10).max(400),
  description: z.string().trim().min(10).max(10_000),
  category: z.string().trim().min(1).max(80),
  technologies: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  thumbnailMediaId: z.string().uuid().nullable().optional(),
  galleryMediaIds: uniqueMediaIdsSchema.default([]),
  liveUrl: httpUrlSchema.nullable().optional(),
  sourceUrl: httpUrlSchema.nullable().optional(),
  featured: z.boolean().default(false),
  isPublished: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});
export const updateProjectSchema = insertProjectSchema.partial();

export const insertServiceSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: slugSchema,
  description: z.string().trim().min(10).max(10_000),
  features: z.array(z.string().trim().min(1).max(180)).max(30).default([]),
  icon: z.string().trim().max(80).nullable().optional(),
  pricingLabel: z.string().trim().max(180).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});
export const updateServiceSchema = insertServiceSchema.partial();

export const insertSkillSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(80),
  level: z.number().int().min(0).max(100),
  icon: z.string().trim().max(80).nullable().optional(),
  imageMediaId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});
export const updateSkillSchema = insertSkillSchema.partial();

export const insertTestimonialSchema = z.object({
  clientName: z.string().trim().min(2).max(120),
  designation: z.string().trim().max(120).nullable().optional(),
  company: z.string().trim().max(180).nullable().optional(),
  reviewContent: z.string().trim().min(10).max(5_000),
  imageMediaId: z.string().uuid().nullable().optional(),
  rating: z.number().int().min(1).max(5).default(5),
  isVisible: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});
export const updateTestimonialSchema = insertTestimonialSchema.partial();

export const articleStatusSchema = z.enum(["draft", "published", "archived"]);

export const insertArticleSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: slugSchema,
  excerpt: z.string().trim().max(500).default(""),
  content: z.string().trim().max(100_000).default(""),
  coverMediaId: z.string().uuid().nullable().optional(),
  category: z.string().trim().max(80).default(""),
  tags: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  seoTitle: z.string().trim().max(180).nullable().optional(),
  seoDescription: z.string().trim().max(320).nullable().optional(),
  status: articleStatusSchema.default("draft"),
  displayOrder: z.number().int().min(0).default(0),
});

export const createArticleSchema = insertArticleSchema.extend({
  slug: slugSchema.optional(),
});
export const updateArticleSchema = insertArticleSchema.partial();

export const insertContactInquirySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(7).max(40),
  company: z.string().trim().max(180).optional(),
  service: z.string().trim().min(1).max(180),
  message: z.string().trim().min(10).max(10_000),
});

export const updateInquiryStatusSchema = z.object({
  status: z.enum(["unread", "read", "replied", "archived"]),
  followUpStatus: z.enum(["pending", "contacted", "completed"]).optional(),
});

export const insertWebsiteSettingSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/, "Setting key must use lowercase letters, numbers and underscores"),
  value: z.record(z.string(), z.unknown()),
});
export const updateWebsiteSettingSchema = z.object({
  value: z.record(z.string(), z.unknown()),
});

export const insertMediaAssetSchema = z.object({
  originalName: z.string().trim().min(1).max(255),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(127),
  sizeBytes: z.number().int().min(1),
  storageProvider: z.enum(["local", "cloudinary"]).default("local"),
  objectKey: z.string().trim().min(1),
  publicUrl: z.string().url(),
  altText: z.string().trim().max(255).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

const nullableHttpUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .refine((value) => {
    if (value === null) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "URL must use HTTP or HTTPS");

export const profileStatIconSchema = z.enum([
  "coffee",
  "check",
  "users",
  "trophy",
  "award",
  "briefcase",
  "code",
  "star",
]);

export const profileStatSchema = z.object({
  label: z.string().trim().min(1).max(60),
  value: z.number().int().min(0).max(1_000_000),
  icon: profileStatIconSchema.default("check"),
});

export const profileSocialLinksSchema = z.object({
  github: nullableHttpUrlSchema.optional().default(null),
  linkedin: nullableHttpUrlSchema.optional().default(null),
  twitter: nullableHttpUrlSchema.optional().default(null),
  website: nullableHttpUrlSchema.optional().default(null),
  instagram: nullableHttpUrlSchema.optional().default(null),
});

export const profileAvailabilitySchema = z.object({
  isAvailable: z.boolean().default(true),
  label: z.string().trim().min(1).max(120).default("Open to work"),
});

export const upsertProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  professionalTitle: z.string().trim().min(2).max(160),
  profileImageMediaId: z.string().uuid().nullable().optional().default(null),
  shortIntro: z.string().trim().min(10).max(500),
  aboutHeadingLine1: z.string().trim().max(160).optional().default(""),
  aboutHeadingLine2: z.string().trim().max(160).optional().default(""),
  aboutDescription: z.string().trim().min(20).max(10_000),
  experienceYears: z.number().int().min(0).max(80).default(0),
  stats: z.array(profileStatSchema).max(6).default([]),
  expertise: z.array(z.string().trim().min(1).max(80)).max(24).default([]),
  resumeUrl: nullableHttpUrlSchema.optional().default(null),
  socialLinks: profileSocialLinksSchema.default({
    github: null,
    linkedin: null,
    twitter: null,
    website: null,
    instagram: null,
  }),
  availabilityStatus: profileAvailabilitySchema.default({
    isAvailable: true,
    label: "Open to work",
  }),
  isPublished: z.boolean().default(false),
});

export type ProfileContentInput = z.infer<typeof upsertProfileSchema>;
