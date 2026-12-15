import { z } from "zod";

const adminActivityItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    "inquiry_received",
    "inquiry_updated",
    "project_created",
    "project_updated",
    "service_created",
    "service_updated",
    "skill_created",
    "skill_updated",
    "profile_saved",
    "profile_updated",
    "media_uploaded",
  ]),
  title: z.string(),
  detail: z.string(),
  occurredAt: z.string().datetime(),
  href: z.string().startsWith("/admin/").nullable(),
});

const adminActivityResponseSchema = z.object({
  items: z.array(adminActivityItemSchema).max(10),
});

export type AdminActivityItem = z.infer<typeof adminActivityItemSchema>;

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

export async function fetchAdminActivity(
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminActivityItem[]> {
  let response: Response;
  try {
    response = await fetcher(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/activity`,
      { method: "GET", credentials: "include" },
    );
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "Unable to load recent activity.");
  }

  const parsed = adminActivityResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned invalid activity data.");
  }
  return parsed.data.items;
}
