import { z } from "zod";

export type ArticleStatus = "draft" | "published" | "archived";

export type AdminArticle = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverMediaId: string | null;
  coverImage: {
    id: string;
    altText: string | null;
    mimeType: string;
    url: string;
  } | null;
  category: string;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  status: ArticleStatus;
  publishedAt: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ArticleFilters = {
  page: number;
  pageSize?: number;
  search: string;
  status: "all" | ArticleStatus;
};

export type ArticleInput = Omit<
  AdminArticle,
  | "id"
  | "coverImage"
  | "publishedAt"
  | "createdAt"
  | "updatedAt"
>;

export type ArticleFormValues = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string;
  seoTitle: string;
  seoDescription: string;
  displayOrder: string;
};

export type ArticleFieldErrors = Record<string, string>;

export class ArticleApiError extends Error {
  fieldErrors: ArticleFieldErrors;

  constructor(message: string, fieldErrors: ArticleFieldErrors = {}) {
    super(message);
    this.name = "ArticleApiError";
    this.fieldErrors = fieldErrors;
  }
}

const mediaSchema = z
  .object({
    id: z.string(),
    altText: z.string().nullable(),
    mimeType: z.string(),
    url: z.string(),
  })
  .nullable();

const articleSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  content: z.string(),
  coverMediaId: z.string().nullable(),
  coverImage: mediaSchema,
  category: z.string(),
  tags: z.array(z.string()),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  status: z.enum(["draft", "published", "archived"]),
  publishedAt: z.string().nullable(),
  displayOrder: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const pageSchema = z.object({
  items: z.array(articleSchema),
  pagination: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  }),
});

function apiError(body: unknown): ArticleApiError {
  if (typeof body !== "object" || body === null) {
    return new ArticleApiError("The article request failed.");
  }

  const message =
    "error" in body && typeof body.error === "string"
      ? body.error
      : "The article request failed.";
  const fieldErrors: ArticleFieldErrors = {};
  if ("details" in body && Array.isArray(body.details)) {
    for (const detail of body.details) {
      if (
        typeof detail === "object" &&
        detail !== null &&
        "field" in detail &&
        typeof detail.field === "string" &&
        "message" in detail &&
        typeof detail.message === "string"
      ) {
        fieldErrors[detail.field] = detail.message;
      }
    }
  }
  return new ArticleApiError(message, fieldErrors);
}

async function request(
  route: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(route, {
      ...init,
      credentials: "include",
    });
  } catch {
    throw new ArticleApiError(
      "Unable to reach the admin service. Check your connection.",
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw apiError(body);
  return body;
}

function articleFromResponse(body: unknown): AdminArticle {
  const parsed = z.object({ item: articleSchema }).safeParse(body);
  if (!parsed.success) {
    throw new ArticleApiError("The admin service returned invalid article data.");
  }
  return parsed.data.item;
}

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

export function validateArticleForm(
  values: ArticleFormValues,
  status: ArticleStatus,
): ArticleFieldErrors {
  const errors: ArticleFieldErrors = {};
  const title = values.title.trim();
  const slug = values.slug.trim();
  const excerpt = values.excerpt.trim();
  const content = values.content.trim();
  const category = values.category.trim();
  const tags = values.tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const displayOrder = Number(values.displayOrder);

  if (title.length < 2 || title.length > 180) {
    errors.title = "Title must be between 2 and 180 characters.";
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug = "Use lowercase letters, numbers, and hyphens.";
  } else if (slug.length > 180) {
    errors.slug = "Slug must be 180 characters or fewer.";
  }
  if (excerpt.length > 500) errors.excerpt = "Excerpt must be 500 characters or fewer.";
  if (content.length > 100_000) {
    errors.content = "Article content must be 100,000 characters or fewer.";
  }
  if (category.length > 80) {
    errors.category = "Category must be 80 characters or fewer.";
  }
  if (tags.length > 30 || tags.some((tag) => tag.length > 50)) {
    errors.tags = "Use up to 30 tags, each no longer than 50 characters.";
  }
  if (values.seoTitle.trim().length > 180) {
    errors.seoTitle = "SEO title must be 180 characters or fewer.";
  }
  if (values.seoDescription.trim().length > 320) {
    errors.seoDescription = "SEO description must be 320 characters or fewer.";
  }
  if (!Number.isInteger(displayOrder) || displayOrder < 0) {
    errors.displayOrder = values.displayOrder.trim()
      ? "Display order must be a non-negative whole number."
      : "Display order is required.";
  }

  if (status === "published") {
    if (excerpt.length < 10) {
      errors.excerpt = "Published articles need an excerpt of at least 10 characters.";
    }
    if (!content) errors.content = "Published articles need article content.";
    if (!category) errors.category = "Published articles need a category.";
  }
  return errors;
}

export async function fetchAdminArticles(
  filters: ArticleFilters,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<z.infer<typeof pageSchema>> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize ?? 10),
    search: filters.search,
    status: filters.status,
  });
  const body = await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/articles?${query}`,
    { method: "GET" },
    fetcher,
  );
  const parsed = pageSchema.safeParse(body);
  if (!parsed.success) {
    throw new ArticleApiError("The admin service returned invalid article data.");
  }
  return parsed.data;
}

export async function fetchAdminArticle(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminArticle> {
  const body = await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/articles/${encodeURIComponent(id)}`,
    { method: "GET" },
    fetcher,
  );
  return articleFromResponse(body);
}

export async function saveAdminArticle(
  id: string | null,
  input: ArticleInput,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminArticle> {
  const route = `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/articles${
    id ? `/${encodeURIComponent(id)}` : ""
  }`;
  const body = await request(
    route,
    {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    fetcher,
  );
  return articleFromResponse(body);
}

export async function deleteAdminArticle(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<void> {
  await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/articles/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetcher,
  );
}
