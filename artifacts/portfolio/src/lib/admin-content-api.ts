export type AdminContentType =
  | "projects"
  | "services"
  | "skills"
  | "testimonials";

export type AdminContentItem = Record<string, unknown> & { id: string };

export type AdminContentPage = {
  items: AdminContentItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

const adminContentPageSchema = z.object({
  items: z.array(z.object({ id: z.string() }).passthrough()),
  pagination: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  }),
});

function getErrorMessage(body: unknown): string | undefined {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    if (
      "details" in body &&
      Array.isArray(body.details) &&
      typeof body.details[0] === "object" &&
      body.details[0] !== null &&
      "message" in body.details[0] &&
      typeof body.details[0].message === "string"
    ) {
      return body.details[0].message;
    }
    return body.error;
  }
  return undefined;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

async function request(
  route: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(route, { ...init, credentials: "include" });
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  const body: unknown = await readJson(response);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "The content request failed.");
  }
  return body;
}

export async function fetchAdminContent(
  type: AdminContentType,
  filters: { page: number; search: string; status: string; category: string },
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminContentPage> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: "10",
    search: filters.search,
    status: filters.status,
  });
  if (filters.category) query.set("category", filters.category);

  const body = await request(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/${type}?${query}`,
    { method: "GET" },
    fetcher,
  );
  const parsed = adminContentPageSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned invalid content.");
  }
  return parsed.data;
}

export async function saveAdminContent(
  type: AdminContentType,
  id: string | null,
  payload: Record<string, unknown>,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const route = `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/${type}${
    id ? `/${encodeURIComponent(id)}` : ""
  }`;
  await request(
    route,
    {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    fetcher,
  );
}

export async function deleteAdminContent(
  type: AdminContentType,
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const route = `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/${type}/${encodeURIComponent(id)}`;
  await request(route, { method: "DELETE" }, fetcher);
}

export async function uploadAdminImage(
  file: File,
  altText: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  const route = `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/media`;
  const body = await request(
    route,
    {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        "X-File-Name": encodeURIComponent(file.name),
        "X-Image-Alt": encodeURIComponent(altText),
      },
      body: file,
    },
    fetcher,
  );
  if (
    typeof body !== "object" ||
    body === null ||
    !("media" in body) ||
    typeof body.media !== "object" ||
    body.media === null ||
    !("id" in body.media) ||
    typeof body.media.id !== "string" ||
    !("url" in body.media) ||
    typeof body.media.url !== "string"
  ) {
    throw new Error("The admin service returned invalid image details.");
  }
  return { id: body.media.id, url: body.media.url };
}
import { z } from "zod";

