import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import {
  articles,
  mediaAssets,
  projectGalleryImages,
  projects,
  requireDb,
  services,
  skills,
  testimonials,
  websiteSettings,
  insertProjectSchema,
  insertServiceSchema,
  insertSkillSchema,
  insertTestimonialSchema,
  updateProjectSchema,
  updateServiceSchema,
  updateSkillSchema,
  updateTestimonialSchema,
  insertArticleSchema,
  updateArticleSchema,
  upsertProfileSchema,
  type ProfileContentInput,
} from "@workspace/db";
import type { z } from "zod";

export type ContentStatus =
  | "all"
  | "published"
  | "draft"
  | "archived"
  | "active"
  | "inactive";

export type ContentListQuery = {
  page: number;
  pageSize: number;
  search?: string;
  category?: string;
  status: ContentStatus;
  featured?: boolean;
};

export type ContentPage<T> = {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type MediaReference = {
  id: string;
  altText: string | null;
  mimeType: string;
  url: string;
};

export type ProjectRecord = {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  category: string;
  technologies: string[];
  thumbnailMediaId: string | null;
  thumbnail: MediaReference | null;
  gallery: Array<MediaReference & { sortOrder: number }>;
  liveUrl: string | null;
  sourceUrl: string | null;
  featured: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

export type ServiceRecord = typeof services.$inferSelect;

export type SkillRecord = Omit<
  typeof skills.$inferSelect,
  "imageMediaId"
> & {
  imageMediaId: string | null;
  image: MediaReference | null;
};

export type TestimonialRecord = Omit<
  typeof testimonials.$inferSelect,
  "imageMediaId"
> & {
  imageMediaId: string | null;
  image: MediaReference | null;
};

export type ArticleRecord = typeof articles.$inferSelect & {
  coverImage: MediaReference | null;
};

export type ProfileRecord = ProfileContentInput & {
  profileImage: MediaReference | null;
  updatedAt: Date;
};

const PROFILE_SETTING_KEY = "profile";

type ProjectCreate = z.infer<typeof insertProjectSchema>;
type ProjectUpdate = z.infer<typeof updateProjectSchema>;
type ServiceCreate = z.infer<typeof insertServiceSchema>;
type ServiceUpdate = z.infer<typeof updateServiceSchema>;
type SkillCreate = z.infer<typeof insertSkillSchema>;
type SkillUpdate = z.infer<typeof updateSkillSchema>;
type TestimonialCreate = z.infer<typeof insertTestimonialSchema>;
type TestimonialUpdate = z.infer<typeof updateTestimonialSchema>;
type ArticleCreate = z.infer<typeof insertArticleSchema>;
type ArticleUpdate = z.infer<typeof updateArticleSchema>;

export type ArticleStatus = ArticleRecord["status"];

const pageResult = <T>(
  items: T[],
  total: number,
  query: ContentListQuery,
): ContentPage<T> => ({
  items,
  pagination: {
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  },
});


function mediaReference(
  asset: typeof mediaAssets.$inferSelect | null,
  mediaPath: string,
): MediaReference | null {
  if (!asset) {
    return null;
  }

  return {
    id: asset.id,
    altText: asset.altText,
    mimeType: asset.mimeType,
    url:
      asset.storageProvider === "cloudinary"
        ? asset.publicUrl
        : `${mediaPath}/${asset.id}`,
  };
}


function projectFilters(query: ContentListQuery, publicOnly: boolean) {
  const conditions = [];
  if (publicOnly || query.status === "published") {
    conditions.push(eq(projects.isPublished, true));
  } else if (query.status === "draft") {
    conditions.push(eq(projects.isPublished, false));
  }
  if (query.category) {
    conditions.push(eq(projects.category, query.category));
  }
  if (query.featured !== undefined) {
    conditions.push(eq(projects.featured, query.featured));
  }
  if (query.search) {
    const search = `%${query.search}%`;
    conditions.push(
      or(
        ilike(projects.title, search),
        ilike(projects.slug, search),
        ilike(projects.shortDescription, search),
        ilike(projects.description, search),
        ilike(projects.category, search),
      ),
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

function serviceFilters(query: ContentListQuery, publicOnly: boolean) {
  const conditions = [];
  if (publicOnly || query.status === "active") {
    conditions.push(eq(services.isActive, true));
  } else if (query.status === "inactive") {
    conditions.push(eq(services.isActive, false));
  }
  if (query.search) {
    const search = `%${query.search}%`;
    conditions.push(
      or(
        ilike(services.title, search),
        ilike(services.slug, search),
        ilike(services.description, search),
      ),
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

function skillFilters(query: ContentListQuery, publicOnly: boolean) {
  const conditions = [];
  if (publicOnly || query.status === "active") {
    conditions.push(eq(skills.isActive, true));
  } else if (query.status === "inactive") {
    conditions.push(eq(skills.isActive, false));
  }
  if (query.category) {
    conditions.push(eq(skills.category, query.category));
  }
  if (query.search) {
    const search = `%${query.search}%`;
    conditions.push(
      or(
        ilike(skills.name, search),
        ilike(skills.category, search),
      ),
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

function testimonialFilters(query: ContentListQuery, publicOnly: boolean) {
  const conditions = [];
  if (publicOnly || query.status === "active") {
    conditions.push(eq(testimonials.isVisible, true));
  } else if (query.status === "inactive") {
    conditions.push(eq(testimonials.isVisible, false));
  }
  if (query.search) {
    const search = `%${query.search}%`;
    conditions.push(
      or(
        ilike(testimonials.clientName, search),
        ilike(testimonials.designation, search),
        ilike(testimonials.company, search),
        ilike(testimonials.reviewContent, search),
      ),
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

function articleFilters(query: ContentListQuery, publicOnly: boolean) {
  const conditions = [];
  if (publicOnly || query.status === "published") {
    conditions.push(eq(articles.status, "published"));
  } else if (query.status === "draft" || query.status === "archived") {
    conditions.push(eq(articles.status, query.status));
  }
  if (query.category) {
    conditions.push(eq(articles.category, query.category));
  }
  if (query.search) {
    const search = `%${query.search}%`;
    conditions.push(
      or(ilike(articles.title, search), ilike(articles.excerpt, search)),
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

async function attachProjectGallery(
  rows: Array<{
    project: typeof projects.$inferSelect;
    thumbnail: typeof mediaAssets.$inferSelect | null;
  }>,
  mediaPath: string,
): Promise<ProjectRecord[]> {
  if (rows.length === 0) {
    return [];
  }

  const projectIds = rows.map(({ project }) => project.id);
  const galleryRows = await requireDb()
    .select({
      gallery: projectGalleryImages,
      asset: mediaAssets,
    })
    .from(projectGalleryImages)
    .innerJoin(
      mediaAssets,
      eq(projectGalleryImages.mediaAssetId, mediaAssets.id),
    )
    .where(inArray(projectGalleryImages.projectId, projectIds))
    .orderBy(
      asc(projectGalleryImages.sortOrder),
      asc(projectGalleryImages.createdAt),
    );

  const galleryByProject = new Map<
    string,
    Array<MediaReference & { sortOrder: number }>
  >();
  for (const { gallery, asset } of galleryRows) {
    const images = galleryByProject.get(gallery.projectId) ?? [];
    images.push({
      id: asset.id,
      altText: gallery.altText ?? asset.altText,
      mimeType: asset.mimeType,
      url:
        asset.storageProvider === "cloudinary"
          ? asset.publicUrl
          : `${mediaPath}/${asset.id}`,
      sortOrder: gallery.sortOrder,
    });
    galleryByProject.set(gallery.projectId, images);
  }

  return rows.map(({ project, thumbnail }) => ({
    ...project,
    thumbnailMediaId: project.thumbnailMediaId,
    thumbnail: mediaReference(thumbnail, mediaPath),
    gallery: galleryByProject.get(project.id) ?? [],
  }));
}

async function countRows(
  table:
    | typeof projects
    | typeof services
    | typeof skills
    | typeof testimonials
    | typeof articles,
  where: ReturnType<typeof and>,
): Promise<number> {
  const [result] = await requireDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(table)
    .where(where);
  return result?.total ?? 0;
}

export async function listProjects(
  query: ContentListQuery,
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Promise<ContentPage<ProjectRecord>> {
  const database = requireDb();
  const where = projectFilters(query, publicOnly);
  const rows = await database
    .select({ project: projects, thumbnail: mediaAssets })
    .from(projects)
    .leftJoin(mediaAssets, eq(projects.thumbnailMediaId, mediaAssets.id))
    .where(where)
    .orderBy(
      desc(projects.featured),
      asc(projects.sortOrder),
      desc(projects.createdAt),
    )
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  const total = await countRows(projects, where);
  const items = await attachProjectGallery(
    rows,
    publicOnly ? "/api/media" : "/api/admin/media",
  );
  return pageResult(items, total, query);
}

export async function getProject(
  id: string,
  mediaPath = "/api/admin/media",
): Promise<ProjectRecord | null> {
  const rows = await requireDb()
    .select({ project: projects, thumbnail: mediaAssets })
    .from(projects)
    .leftJoin(mediaAssets, eq(projects.thumbnailMediaId, mediaAssets.id))
    .where(eq(projects.id, id))
    .limit(1);
  const [project] = await attachProjectGallery(rows, mediaPath);
  return project ?? null;
}

export async function createProject(
  input: ProjectCreate,
): Promise<ProjectRecord> {
  const { galleryMediaIds, ...projectInput } = input;
  const database = requireDb();
  const [created] = await database.transaction(async (transaction) => {
    const [project] = await transaction
      .insert(projects)
      .values(projectInput)
      .returning();
    if (galleryMediaIds.length > 0) {
      await transaction.insert(projectGalleryImages).values(
        galleryMediaIds.map((mediaAssetId, index) => ({
          projectId: project.id,
          mediaAssetId,
          sortOrder: index,
        })),
      );
    }
    return [project];
  });
  const result = await getProject(created.id);
  if (!result) {
    throw new Error("Created project could not be reloaded.");
  }
  return result;
}

export async function updateProject(
  id: string,
  input: ProjectUpdate,
): Promise<ProjectRecord | null> {
  const { galleryMediaIds, ...projectInput } = input;
  const database = requireDb();
  const updated = await database.transaction(async (transaction) => {
    const [project] = await transaction
      .update(projects)
      .set({ ...projectInput, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning({ id: projects.id });
    if (!project) {
      return false;
    }
    if (galleryMediaIds !== undefined) {
      await transaction
        .delete(projectGalleryImages)
        .where(eq(projectGalleryImages.projectId, id));
      if (galleryMediaIds.length > 0) {
        await transaction.insert(projectGalleryImages).values(
          galleryMediaIds.map((mediaAssetId, index) => ({
            projectId: id,
            mediaAssetId,
            sortOrder: index,
          })),
        );
      }
    }
    return true;
  });
  return updated ? getProject(id) : null;
}

export async function deleteProject(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(projects)
    .where(eq(projects.id, id))
    .returning({ id: projects.id });
  return Boolean(deleted);
}

export async function listServices(
  query: ContentListQuery,
  publicOnly = false,
): Promise<ContentPage<ServiceRecord>> {
  const database = requireDb();
  const where = serviceFilters(query, publicOnly);
  const items = await database
    .select()
    .from(services)
    .where(where)
    .orderBy(asc(services.sortOrder), desc(services.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  const total = await countRows(services, where);
  return pageResult(items, total, query);
}

export async function getService(id: string): Promise<ServiceRecord | null> {
  const [service] = await requireDb()
    .select()
    .from(services)
    .where(eq(services.id, id))
    .limit(1);
  return service ?? null;
}

export async function createService(
  input: ServiceCreate,
): Promise<ServiceRecord> {
  const [service] = await requireDb()
    .insert(services)
    .values(input)
    .returning();
  return service;
}

export async function updateService(
  id: string,
  input: ServiceUpdate,
): Promise<ServiceRecord | null> {
  const [service] = await requireDb()
    .update(services)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(services.id, id))
    .returning();
  return service ?? null;
}

export async function deleteService(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(services)
    .where(eq(services.id, id))
    .returning({ id: services.id });
  return Boolean(deleted);
}

async function attachSkillImages(
  rows: Array<{
    skill: typeof skills.$inferSelect;
    image: typeof mediaAssets.$inferSelect | null;
  }>,
  mediaPath: string,
): Promise<SkillRecord[]> {
  return rows.map(({ skill, image }) => ({
    ...skill,
    image: mediaReference(image, mediaPath),
  }));
}

export async function listSkills(
  query: ContentListQuery,
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Promise<ContentPage<SkillRecord>> {
  const database = requireDb();
  const where = skillFilters(query, publicOnly);
  const rows = await database
    .select({ skill: skills, image: mediaAssets })
    .from(skills)
    .leftJoin(mediaAssets, eq(skills.imageMediaId, mediaAssets.id))
    .where(where)
    .orderBy(asc(skills.sortOrder), asc(skills.name))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  const total = await countRows(skills, where);
  const items = await attachSkillImages(
    rows,
    publicOnly ? "/api/media" : "/api/admin/media",
  );
  return pageResult(items, total, query);
}

export async function getSkill(id: string): Promise<SkillRecord | null> {
  const rows = await requireDb()
    .select({ skill: skills, image: mediaAssets })
    .from(skills)
    .leftJoin(mediaAssets, eq(skills.imageMediaId, mediaAssets.id))
    .where(eq(skills.id, id))
    .limit(1);
  const [skill] = await attachSkillImages(rows, "/api/admin/media");
  return skill ?? null;
}

export async function createSkill(input: SkillCreate): Promise<SkillRecord> {
  const [created] = await requireDb().insert(skills).values(input).returning({
    id: skills.id,
  });
  const skill = await getSkill(created.id);
  if (!skill) {
    throw new Error("Created skill could not be reloaded.");
  }
  return skill;
}

export async function updateSkill(
  id: string,
  input: SkillUpdate,
): Promise<SkillRecord | null> {
  const [updated] = await requireDb()
    .update(skills)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(skills.id, id))
    .returning({ id: skills.id });
  return updated ? getSkill(id) : null;
}

export async function deleteSkill(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(skills)
    .where(eq(skills.id, id))
    .returning({ id: skills.id });
  return Boolean(deleted);
}

export async function listTestimonials(
  query: ContentListQuery,
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Promise<ContentPage<TestimonialRecord>> {
  const database = requireDb();
  const where = testimonialFilters(query, publicOnly);
  const rows = await database
    .select({ testimonial: testimonials, image: mediaAssets })
    .from(testimonials)
    .leftJoin(mediaAssets, eq(testimonials.imageMediaId, mediaAssets.id))
    .where(where)
    .orderBy(asc(testimonials.sortOrder), asc(testimonials.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  const total = await countRows(testimonials, where);
  const mediaPath = publicOnly ? "/api/media" : "/api/admin/media";
  return pageResult(
    rows.map(({ testimonial, image }) => ({
      ...testimonial,
      image: mediaReference(image, mediaPath),
    })),
    total,
    query,
  );
}

export async function getTestimonial(
  id: string,
): Promise<TestimonialRecord | null> {
  const rows = await requireDb()
    .select({ testimonial: testimonials, image: mediaAssets })
    .from(testimonials)
    .leftJoin(mediaAssets, eq(testimonials.imageMediaId, mediaAssets.id))
    .where(eq(testimonials.id, id))
    .limit(1);
  const [row] = rows;
  return row
    ? {
      ...row.testimonial,
      image: mediaReference(row.image, "/api/admin/media"),
    }
    : null;
}

export async function createTestimonial(
  input: TestimonialCreate,
): Promise<TestimonialRecord> {
  const [created] = await requireDb()
    .insert(testimonials)
    .values(input)
    .returning({ id: testimonials.id });
  const testimonial = await getTestimonial(created.id);
  if (!testimonial) {
    throw new Error("Created testimonial could not be reloaded.");
  }
  return testimonial;
}

export async function updateTestimonial(
  id: string,
  input: TestimonialUpdate,
): Promise<TestimonialRecord | null> {
  const [updated] = await requireDb()
    .update(testimonials)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(testimonials.id, id))
    .returning({ id: testimonials.id });
  return updated ? getTestimonial(id) : null;
}

export async function deleteTestimonial(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(testimonials)
    .where(eq(testimonials.id, id))
    .returning({ id: testimonials.id });
  return Boolean(deleted);
}

type ArticlePublishFields = Pick<
  typeof articles.$inferSelect,
  "title" | "excerpt" | "content" | "category"
>;

export function isArticlePublishable(article: ArticlePublishFields): boolean {
  return (
    article.title.trim().length >= 2 &&
    article.excerpt.trim().length >= 10 &&
    article.content.trim().length > 0 &&
    article.category.trim().length > 0
  );
}

export function resolveArticlePublishedAt(
  previousStatus: ArticleStatus | null,
  previousPublishedAt: Date | null,
  nextStatus: ArticleStatus,
  now = new Date(),
): Date | null {
  if (nextStatus !== "published") return null;
  if (previousStatus === "published" && previousPublishedAt) {
    return previousPublishedAt;
  }
  return now;
}

function invalidArticleContentError(): Error & { code: string } {
  return Object.assign(
    new Error("Published articles require a title, excerpt, content, and category."),
    { code: "23514" },
  );
}

export async function listArticles(
  query: ContentListQuery,
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Promise<ContentPage<ArticleRecord>> {
  const database = requireDb();
  const where = articleFilters(query, publicOnly);
  const rows = await database
    .select({ article: articles, coverImage: mediaAssets })
    .from(articles)
    .leftJoin(mediaAssets, eq(articles.coverMediaId, mediaAssets.id))
    .where(where)
    .orderBy(
      asc(articles.displayOrder),
      desc(articles.publishedAt),
      desc(articles.createdAt),
    )
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  const total = await countRows(articles, where);
  const mediaPath = publicOnly ? "/api/media" : "/api/admin/media";
  return pageResult(
    rows.map(({ article, coverImage }) => ({
      ...article,
      coverImage: mediaReference(coverImage, mediaPath),
    })),
    total,
    query,
  );
}

export async function getArticle(
  id: string,
  mediaPath = "/api/admin/media",
): Promise<ArticleRecord | null> {
  const [row] = await requireDb()
    .select({ article: articles, coverImage: mediaAssets })
    .from(articles)
    .leftJoin(mediaAssets, eq(articles.coverMediaId, mediaAssets.id))
    .where(eq(articles.id, id))
    .limit(1);
  return row
    ? {
      ...row.article,
      coverImage: mediaReference(row.coverImage, mediaPath),
    }
    : null;
}

export async function getPublicArticleBySlug(
  slug: string,
): Promise<ArticleRecord | null> {
  const [row] = await requireDb()
    .select({ article: articles, coverImage: mediaAssets })
    .from(articles)
    .leftJoin(mediaAssets, eq(articles.coverMediaId, mediaAssets.id))
    .where(and(eq(articles.slug, slug), eq(articles.status, "published")))
    .limit(1);
  return row
    ? {
      ...row.article,
      coverImage: mediaReference(row.coverImage, "/api/media"),
    }
    : null;
}

export async function createArticle(input: ArticleCreate): Promise<ArticleRecord> {
  if (input.status === "published" && !isArticlePublishable(input)) {
    throw invalidArticleContentError();
  }
  const now = new Date();
  const [created] = await requireDb()
    .insert(articles)
    .values({
      ...input,
      publishedAt: resolveArticlePublishedAt(null, null, input.status, now),
      updatedAt: now,
    })
    .returning({ id: articles.id });
  const article = await getArticle(created.id);
  if (!article) {
    throw new Error("Created article could not be reloaded.");
  }
  return article;
}

export async function updateArticle(
  id: string,
  input: ArticleUpdate,
): Promise<ArticleRecord | null> {
  const database = requireDb();
  const updated = await database.transaction(async (transaction) => {
    const [existing] = await transaction
      .select()
      .from(articles)
      .where(eq(articles.id, id))
      .limit(1)
      .for("update");
    if (!existing) return false;

    const next = { ...existing, ...input };
    if (next.status === "published" && !isArticlePublishable(next)) {
      throw invalidArticleContentError();
    }

    const now = new Date();
    const [row] = await transaction
      .update(articles)
      .set({
        ...input,
        publishedAt: resolveArticlePublishedAt(
          existing.status,
          existing.publishedAt,
          next.status,
          now,
        ),
        updatedAt: now,
      })
      .where(eq(articles.id, id))
      .returning({ id: articles.id });
    return Boolean(row);
  });
  return updated ? getArticle(id) : null;
}

export async function deleteArticle(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(articles)
    .where(eq(articles.id, id))
    .returning({ id: articles.id });
  return Boolean(deleted);
}

export async function getMediaAsset(id: string) {
  const [asset] = await requireDb()
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);
  return asset ?? null;
}

export async function getPublicMediaAsset(id: string) {
  const [asset] = await requireDb()
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, id),
        sql`(
          exists (
            select 1 from ${projects}
            where ${projects.thumbnailMediaId} = ${mediaAssets.id}
              and ${projects.isPublished} = true
          )
          or exists (
            select 1 from ${projectGalleryImages}
            inner join ${projects}
              on ${projects.id} = ${projectGalleryImages.projectId}
            where ${projectGalleryImages.mediaAssetId} = ${mediaAssets.id}
              and ${projects.isPublished} = true
          )
          or exists (
            select 1 from ${skills}
            where ${skills.imageMediaId} = ${mediaAssets.id}
              and ${skills.isActive} = true
          )
          or exists (
            select 1 from ${testimonials}
            where ${testimonials.imageMediaId} = ${mediaAssets.id}
              and ${testimonials.isVisible} = true
          )
          or exists (
            select 1 from ${articles}
            where ${articles.coverMediaId} = ${mediaAssets.id}
              and ${articles.status} = 'published'
          )
          or exists (
            select 1 from ${websiteSettings}
            where ${websiteSettings.key} = ${PROFILE_SETTING_KEY}
              and ${websiteSettings.value}->>'isPublished' = 'true'
              and ${websiteSettings.value}->>'profileImageMediaId' = ${mediaAssets.id}::text
          )
        )`,
      ),
    )
    .limit(1);
  return asset ?? null;
}


export async function createMediaAsset(input: {
  id: string;
  adminUserId: string;
  originalName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  objectKey: string;
  altText: string | null;
  storageProvider: "local" | "cloudinary";
  publicUrl: string;
}) {
  const { adminUserId, ...mediaInput } = input;

  const [asset] = await requireDb()
    .insert(mediaAssets)
    .values({
      ...mediaInput,
      uploadedByAdminId: adminUserId,
    })
    .returning();

  return asset;
}


export async function getProfile(
  options: { publicOnly?: boolean } = {},
): Promise<ProfileRecord | null> {
  const publicOnly = options.publicOnly ?? false;
  const mediaPath = publicOnly ? "/api/media" : "/api/admin/media";
  const [row] = await requireDb()
    .select()
    .from(websiteSettings)
    .where(eq(websiteSettings.key, PROFILE_SETTING_KEY))
    .limit(1);

  if (!row) {
    return null;
  }

  const parsed = upsertProfileSchema.safeParse(row.value);
  if (!parsed.success) {
    return null;
  }

  const profileData = parsed.data;
  if (publicOnly && !profileData.isPublished) {
    return null;
  }

  let profileImage: MediaReference | null = null;
  if (profileData.profileImageMediaId) {
    const asset = await getMediaAsset(profileData.profileImageMediaId);
    profileImage = mediaReference(asset, mediaPath);
  }

  return {
    ...profileData,
    profileImage,
    updatedAt: row.updatedAt,
  };
}

export async function upsertProfile(
  input: ProfileContentInput,
  adminId: string,
): Promise<ProfileRecord> {
  const db = requireDb();
  if (input.profileImageMediaId) {
    const asset = await getMediaAsset(input.profileImageMediaId);
    if (!asset) {
      const error = new Error("Selected profile image was not found.");
      (error as Error & { code?: string }).code = "23503";
      throw error;
    }
  }

  await db
    .insert(websiteSettings)
    .values({
      key: PROFILE_SETTING_KEY,
      value: input as unknown as Record<string, unknown>,
      updatedByAdminId: adminId,
    })
    .onConflictDoUpdate({
      target: websiteSettings.key,
      set: {
        value: input as unknown as Record<string, unknown>,
        updatedByAdminId: adminId,
        updatedAt: new Date(),
      },
    });

  const saved = await getProfile({ publicOnly: false });
  if (!saved) {
    throw new Error("Saved profile could not be reloaded.");
  }
  return saved;
}
