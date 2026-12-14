import { z } from "zod";

export const inquiryStatuses = ["all", "new", "read", "replied", "archived"] as const;
export type InquiryStatus = (typeof inquiryStatuses)[number];
export type InquiryManagedStatus = Exclude<InquiryStatus, "all">;

const inquirySchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  phone: z.string(),
  company: z.string().nullable(),
  service: z.string(),
  message: z.string(),
  status: z.enum(["new", "read", "replied", "archived"]),
  followUpStatus: z.enum(["pending", "contacted", "completed"]),
  repliedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const inquiryPageSchema = z.object({
  items: z.array(inquirySchema),
  pagination: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  }),
});

const inquiryStatsSchema = z.object({
  total: z.number().int().min(0),
  new: z.number().int().min(0),
  read: z.number().int().min(0),
  replied: z.number().int().min(0),
  archived: z.number().int().min(0),
});

export type AdminInquiry = z.infer<typeof inquirySchema>;
export type AdminInquiryPage = z.infer<typeof inquiryPageSchema>;
export type AdminInquiryStats = z.infer<typeof inquiryStatsSchema>;

function getErrorMessage(body: unknown): string | undefined {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return undefined;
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

  const body: unknown =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "The inquiry request failed.");
  }
  return body;
}

function apiPath(apiBaseUrl: string, suffix = ""): string {
  return `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/inquiries${suffix}`;
}

function parseInquiry(body: unknown): AdminInquiry {
  const parsed = z.object({ item: inquirySchema }).safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned invalid inquiry details.");
  }
  return parsed.data.item;
}

export async function fetchAdminInquiries(
  filters: {
    page: number;
    search: string;
    status: InquiryStatus;
  },
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiryPage> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: "10",
    search: filters.search,
    status: filters.status,
  });
  const body = await request(`${apiPath(apiBaseUrl)}?${query}`, { method: "GET" }, fetcher);
  const parsed = inquiryPageSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned invalid inquiry data.");
  }
  return parsed.data;
}

export async function fetchAdminInquiry(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiry> {
  return parseInquiry(
    await request(
      apiPath(apiBaseUrl, `/${encodeURIComponent(id)}`),
      { method: "GET" },
      fetcher,
    ),
  );
}

export async function fetchAdminInquiryStats(
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiryStats> {
  const body = await request(
    apiPath(apiBaseUrl, "/stats"),
    { method: "GET" },
    fetcher,
  );
  const parsed = z.object({ stats: inquiryStatsSchema }).safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned invalid inquiry statistics.");
  }
  return parsed.data.stats;
}

export async function updateAdminInquiryStatus(
  id: string,
  status: Exclude<InquiryManagedStatus, "archived">,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiry> {
  return parseInquiry(
    await request(
      apiPath(apiBaseUrl, `/${encodeURIComponent(id)}/status`),
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      },
      fetcher,
    ),
  );
}

async function updateInquiryArchiveState(
  id: string,
  action: "archive" | "restore",
  apiBaseUrl: string,
  fetcher: typeof fetch,
): Promise<AdminInquiry> {
  return parseInquiry(
    await request(
      apiPath(apiBaseUrl, `/${encodeURIComponent(id)}/${action}`),
      { method: "PATCH" },
      fetcher,
    ),
  );
}

export function archiveAdminInquiry(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiry> {
  return updateInquiryArchiveState(id, "archive", apiBaseUrl, fetcher);
}

export function restoreAdminInquiry(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminInquiry> {
  return updateInquiryArchiveState(id, "restore", apiBaseUrl, fetcher);
}

export async function deleteAdminInquiry(
  id: string,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<void> {
  await request(
    apiPath(apiBaseUrl, `/${encodeURIComponent(id)}`),
    { method: "DELETE" },
    fetcher,
  );
}
