import {
  and,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { contactInquiries, requireDb } from "@workspace/db";

export type AdminInquiryStatus = "new" | "read" | "replied" | "archived";

export type InquiryListQuery = {
  page: number;
  pageSize: number;
  search: string;
  status: "all" | AdminInquiryStatus;
};

type InquiryFields = Pick<
  typeof contactInquiries.$inferSelect,
  | "id"
  | "fullName"
  | "email"
  | "phone"
  | "company"
  | "service"
  | "message"
  | "status"
  | "followUpStatus"
  | "repliedAt"
  | "archivedAt"
  | "createdAt"
  | "updatedAt"
>;

export type AdminInquiry = Omit<InquiryFields, "status"> & {
  status: AdminInquiryStatus;
};

export type InquiryPage = {
  items: AdminInquiry[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type InquiryStats = {
  total: number;
  new: number;
  read: number;
  replied: number;
  archived: number;
};

export type UpdateInquiryStatusResult =
  | { kind: "updated"; item: AdminInquiry }
  | { kind: "archived" }
  | { kind: "not_found" };

const inquiryColumns = {
  id: contactInquiries.id,
  fullName: contactInquiries.fullName,
  email: contactInquiries.email,
  phone: contactInquiries.phone,
  company: contactInquiries.company,
  service: contactInquiries.service,
  message: contactInquiries.message,
  status: contactInquiries.status,
  followUpStatus: contactInquiries.followUpStatus,
  repliedAt: contactInquiries.repliedAt,
  archivedAt: contactInquiries.archivedAt,
  createdAt: contactInquiries.createdAt,
  updatedAt: contactInquiries.updatedAt,
};

function toAdminInquiry(row: InquiryFields): AdminInquiry {
  const isArchived = row.archivedAt !== null || row.status === "archived";
  return {
    ...row,
    status: isArchived
      ? "archived"
      : row.status === "unread"
        ? "new"
        : row.status,
  };
}

export function buildInquiryFilters(query: InquiryListQuery) {
  const conditions = [];

  if (query.status === "archived") {
    const archived = or(
      isNotNull(contactInquiries.archivedAt),
      eq(contactInquiries.status, "archived"),
    );
    if (archived) conditions.push(archived);
  } else if (query.status !== "all") {
    const databaseStatus = query.status === "new" ? "unread" : query.status;
    const activeStatus = and(
      eq(contactInquiries.status, databaseStatus),
      isNull(contactInquiries.archivedAt),
    );
    if (activeStatus) {
      conditions.push(activeStatus);
    }
  }

  if (query.search) {
    const escapedSearch = query.search.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escapedSearch}%`;
    const matches = or(
      ilike(contactInquiries.fullName, pattern),
      ilike(contactInquiries.email, pattern),
      ilike(contactInquiries.service, pattern),
      ilike(contactInquiries.message, pattern),
    );
    if (matches) conditions.push(matches);
  }

  return conditions.length ? and(...conditions) : undefined;
}

export async function listAdminInquiries(
  query: InquiryListQuery,
): Promise<InquiryPage> {
  const database = requireDb();
  const where = buildInquiryFilters(query);
  const [rows, countRows] = await Promise.all([
    database
      .select(inquiryColumns)
      .from(contactInquiries)
      .where(where)
      .orderBy(desc(contactInquiries.createdAt), desc(contactInquiries.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(contactInquiries)
      .where(where),
  ]);
  const count = countRows[0];
  if (!count) {
    throw new Error("Inquiry count query returned no result.");
  }

  return {
    items: rows.map(toAdminInquiry),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: count.total,
      totalPages: Math.ceil(count.total / query.pageSize),
    },
  };
}

export async function getAdminInquiry(id: string): Promise<AdminInquiry | null> {
  const [row] = await requireDb()
    .select(inquiryColumns)
    .from(contactInquiries)
    .where(eq(contactInquiries.id, id))
    .limit(1);
  return row ? toAdminInquiry(row) : null;
}

export async function getAdminInquiryStats(): Promise<InquiryStats> {
  const [stats] = await requireDb()
    .select({
      total: sql<number>`count(*)::int`,
      new: sql<number>`count(*) filter (where ${contactInquiries.status} = 'unread' and ${contactInquiries.archivedAt} is null)::int`,
      read: sql<number>`count(*) filter (where ${contactInquiries.status} = 'read' and ${contactInquiries.archivedAt} is null)::int`,
      replied: sql<number>`count(*) filter (where ${contactInquiries.status} = 'replied' and ${contactInquiries.archivedAt} is null)::int`,
      archived: sql<number>`count(*) filter (where ${contactInquiries.archivedAt} is not null or ${contactInquiries.status} = 'archived')::int`,
    })
    .from(contactInquiries);
  if (!stats) {
    throw new Error("Inquiry statistics query returned no result.");
  }
  return stats;
}

export async function updateAdminInquiryStatus(
  id: string,
  status: Exclude<AdminInquiryStatus, "archived">,
): Promise<UpdateInquiryStatusResult> {
  const database = requireDb();
  const now = new Date();
  const databaseStatus = status === "new" ? "unread" : status;
  const [row] = await database
    .update(contactInquiries)
    .set({
      status: databaseStatus,
      updatedAt: now,
      ...(status === "replied" ? { repliedAt: now } : {}),
    })
    .where(
      and(
        eq(contactInquiries.id, id),
        isNull(contactInquiries.archivedAt),
        ne(contactInquiries.status, "archived"),
      ),
    )
    .returning(inquiryColumns);
  if (row) {
    return { kind: "updated", item: toAdminInquiry(row) };
  }

  const existing = await getAdminInquiry(id);
  return existing
    ? { kind: "archived" }
    : { kind: "not_found" };
}

export async function archiveAdminInquiry(
  id: string,
): Promise<AdminInquiry | null> {
  const now = new Date();
  const [row] = await requireDb()
    .update(contactInquiries)
    .set({ archivedAt: now, updatedAt: now })
    .where(
      and(
        eq(contactInquiries.id, id),
        isNull(contactInquiries.archivedAt),
        ne(contactInquiries.status, "archived"),
      ),
    )
    .returning(inquiryColumns);
  return row ? toAdminInquiry(row) : getAdminInquiry(id);
}

export async function restoreAdminInquiry(
  id: string,
): Promise<AdminInquiry | null> {
  const database = requireDb();
  const [existing] = await database
    .select(inquiryColumns)
    .from(contactInquiries)
    .where(eq(contactInquiries.id, id))
    .limit(1);
  if (!existing) {
    return null;
  }

  const isArchived =
    existing.archivedAt !== null || existing.status === "archived";
  if (!isArchived) {
    return toAdminInquiry(existing);
  }

  const [row] = await database
    .update(contactInquiries)
    .set({
      archivedAt: null,
      updatedAt: new Date(),
      ...(existing.status === "archived" ? { status: "unread" } : {}),
    })
    .where(eq(contactInquiries.id, id))
    .returning(inquiryColumns);
  return row ? toAdminInquiry(row) : getAdminInquiry(id);
}

export async function deleteAdminInquiry(id: string): Promise<boolean> {
  const [deleted] = await requireDb()
    .delete(contactInquiries)
    .where(eq(contactInquiries.id, id))
    .returning({ id: contactInquiries.id });
  return Boolean(deleted);
}
