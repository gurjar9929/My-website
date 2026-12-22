export type PublicArticleSummary = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl: string | null;
  coverImageAlt: string;
  category: string;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  publishedAt: string | null;
  displayOrder: number;
};

export type PublicArticle = PublicArticleSummary & {
  content: string;
};

export type PublicArticleFilters = {
  page: number;
  pageSize: number;
  search: string;
  category: string;
};

export type PublicArticlePage = {
  items: PublicArticleSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export class PublicArticleNotFoundError extends Error {
  constructor() {
    super("This article could not be found.");
    this.name = "PublicArticleNotFoundError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isPublicArticleSummary(
  value: unknown,
): value is PublicArticleSummary {
  return (
    isRecord(value) &&
    Object.keys(value).every((key) =>
      [
        "id",
        "title",
        "slug",
        "excerpt",
        "coverImageUrl",
        "coverImageAlt",
        "category",
        "tags",
        "seoTitle",
        "seoDescription",
        "publishedAt",
        "displayOrder",
      ].includes(key),
    ) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.slug === "string" &&
    typeof value.excerpt === "string" &&
    isNullableString(value.coverImageUrl) &&
    typeof value.coverImageAlt === "string" &&
    typeof value.category === "string" &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === "string") &&
    isNullableString(value.seoTitle) &&
    isNullableString(value.seoDescription) &&
    isNullableString(value.publishedAt) &&
    typeof value.displayOrder === "number" &&
    Number.isInteger(value.displayOrder) &&
    value.displayOrder >= 0
  );
}

function isPublicArticle(value: unknown): value is PublicArticle {
  return (
    isRecord(value) &&
    Object.prototype.hasOwnProperty.call(value, "content") &&
    typeof value.content === "string" &&
    isPublicArticleSummary(
      Object.fromEntries(
        Object.entries(value).filter(([key]) => key !== "content"),
      ),
    )
  );
}

async function readResponse(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

async function request(
  url: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<Response> {
  try {
    return await fetcher(url, {
      method: "GET",
      ...(signal ? { signal } : {}),
    });
  } catch {
    if (signal?.aborted) throw new Error("The article request was cancelled.");
    throw new Error("Unable to load published articles.");
  }
}

export async function fetchPublicArticles(
  filters: PublicArticleFilters,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<PublicArticlePage> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
    search: filters.search,
  });
  if (filters.category.trim()) {
    query.set("category", filters.category.trim());
  }

  const response = await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/content/articles?${query}`,
    fetcher,
    signal,
  );
  const body = await readResponse(response);
  if (!response.ok) {
    throw new Error("Published articles are temporarily unavailable.");
  }
  if (
    !isRecord(body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isPublicArticleSummary) ||
    !isRecord(body.pagination) ||
    !isInteger(body.pagination.page) ||
    !isInteger(body.pagination.pageSize) ||
    !isInteger(body.pagination.total) ||
    !isInteger(body.pagination.totalPages)
  ) {
    throw new Error("The portfolio service returned invalid article data.");
  }
  return {
    items: body.items,
    pagination: {
      page: body.pagination.page,
      pageSize: body.pagination.pageSize,
      total: body.pagination.total,
      totalPages: body.pagination.totalPages,
    },
  };
}

export async function fetchPublicArticle(
  slug: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<PublicArticle> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
    throw new PublicArticleNotFoundError();
  }

  const response = await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/content/articles/${encodeURIComponent(slug)}`,
    fetcher,
    signal,
  );
  const body = await readResponse(response);
  if (response.status === 404) throw new PublicArticleNotFoundError();
  if (!response.ok) {
    throw new Error("Published articles are temporarily unavailable.");
  }
  if (
    !isRecord(body) ||
    !isPublicArticle(body.article)
  ) {
    throw new Error("The portfolio service returned invalid article data.");
  }
  return body.article;
}
