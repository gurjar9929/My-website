import { desc, eq } from "drizzle-orm";
import {
  contactInquiries,
  mediaAssets,
  projects,
  requireDb,
  services,
  skills,
  websiteSettings,
} from "@workspace/db";

const activityLimit = 10;

export type AdminActivityKind =
  | "inquiry_received"
  | "inquiry_updated"
  | "project_created"
  | "project_updated"
  | "service_created"
  | "service_updated"
  | "skill_created"
  | "skill_updated"
  | "profile_saved"
  | "profile_updated"
  | "media_uploaded";

export type AdminActivityItem = {
  id: string;
  kind: AdminActivityKind;
  title: string;
  detail: string;
  occurredAt: string;
  href: string | null;
};

type TimestampedRecord = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};

type NamedTimestampedRecord = TimestampedRecord & {
  name: string;
};

export type AdminActivityRows = {
  inquiries: TimestampedRecord[];
  projects: Array<TimestampedRecord & { title: string }>;
  services: NamedTimestampedRecord[];
  skills: NamedTimestampedRecord[];
  media: Array<{ id: string; createdAt: Date }>;
  profile: TimestampedRecord | null;
};

function addRecordActivity(
  items: AdminActivityItem[],
  row: TimestampedRecord,
  prefix: string,
  createdKind: AdminActivityKind,
  updatedKind: AdminActivityKind,
  createdTitle: string,
  updatedTitle: string,
  detail: string,
  href: string | null,
): void {
  items.push({
    id: `${prefix}:${row.id}:created`,
    kind: createdKind,
    title: createdTitle,
    detail,
    occurredAt: row.createdAt.toISOString(),
    href,
  });

  if (row.updatedAt.getTime() > row.createdAt.getTime()) {
    items.push({
      id: `${prefix}:${row.id}:updated`,
      kind: updatedKind,
      title: updatedTitle,
      detail,
      occurredAt: row.updatedAt.toISOString(),
      href,
    });
  }
}

export function buildAdminActivityItems(
  rows: AdminActivityRows,
  limit = activityLimit,
): AdminActivityItem[] {
  const items: AdminActivityItem[] = [];

  for (const inquiry of rows.inquiries) {
    addRecordActivity(
      items,
      inquiry,
      "inquiry",
      "inquiry_received",
      "inquiry_updated",
      "Contact inquiry received",
      "Contact inquiry updated",
      "A contact inquiry was received.",
      "/admin/inquiries",
    );
  }

  for (const project of rows.projects) {
    addRecordActivity(
      items,
      project,
      "project",
      "project_created",
      "project_updated",
      "Project created",
      "Project updated",
      project.title,
      "/admin/projects",
    );
  }

  for (const service of rows.services) {
    addRecordActivity(
      items,
      service,
      "service",
      "service_created",
      "service_updated",
      "Service created",
      "Service updated",
      service.name,
      "/admin/services",
    );
  }

  for (const skill of rows.skills) {
    addRecordActivity(
      items,
      skill,
      "skill",
      "skill_created",
      "skill_updated",
      "Skill created",
      "Skill updated",
      skill.name,
      "/admin/skills",
    );
  }

  for (const media of rows.media) {
    items.push({
      id: `media:${media.id}:created`,
      kind: "media_uploaded",
      title: "Image uploaded",
      detail: "An image was added to the media library.",
      occurredAt: media.createdAt.toISOString(),
      href: null,
    });
  }

  if (rows.profile) {
    const updated =
      rows.profile.updatedAt.getTime() > rows.profile.createdAt.getTime();
    items.push({
      id: `profile:${rows.profile.id}:${updated ? "updated" : "saved"}`,
      kind: updated ? "profile_updated" : "profile_saved",
      title: updated ? "Profile / About updated" : "Profile / About saved",
      detail: "Profile and About content",
      occurredAt: rows.profile.updatedAt.toISOString(),
      href: "/admin/profile",
    });
  }

  return items
    .sort((left, right) => {
      const timeDifference =
        new Date(right.occurredAt).getTime() -
        new Date(left.occurredAt).getTime();
      return timeDifference || left.id.localeCompare(right.id);
    })
    .slice(0, limit);
}

export async function listRecentAdminActivity(): Promise<AdminActivityItem[]> {
  const database = requireDb();
  const [inquiries, projectRows, serviceRows, skillRows, mediaRows, profileRows] =
    await Promise.all([
      database
        .select({
          id: contactInquiries.id,
          createdAt: contactInquiries.createdAt,
          updatedAt: contactInquiries.updatedAt,
        })
        .from(contactInquiries)
        .orderBy(desc(contactInquiries.updatedAt))
        .limit(activityLimit),
      database
        .select({
          id: projects.id,
          title: projects.title,
          createdAt: projects.createdAt,
          updatedAt: projects.updatedAt,
        })
        .from(projects)
        .orderBy(desc(projects.updatedAt))
        .limit(activityLimit),
      database
        .select({
          id: services.id,
          name: services.title,
          createdAt: services.createdAt,
          updatedAt: services.updatedAt,
        })
        .from(services)
        .orderBy(desc(services.updatedAt))
        .limit(activityLimit),
      database
        .select({
          id: skills.id,
          name: skills.name,
          createdAt: skills.createdAt,
          updatedAt: skills.updatedAt,
        })
        .from(skills)
        .orderBy(desc(skills.updatedAt))
        .limit(activityLimit),
      database
        .select({
          id: mediaAssets.id,
          createdAt: mediaAssets.createdAt,
        })
        .from(mediaAssets)
        .orderBy(desc(mediaAssets.createdAt))
        .limit(activityLimit),
      database
        .select({
          id: websiteSettings.id,
          createdAt: websiteSettings.createdAt,
          updatedAt: websiteSettings.updatedAt,
        })
        .from(websiteSettings)
        .where(eq(websiteSettings.key, "profile"))
        .limit(1),
    ]);

  return buildAdminActivityItems({
    inquiries,
    projects: projectRows,
    services: serviceRows,
    skills: skillRows,
    media: mediaRows,
    profile: profileRows[0] ?? null,
  });
}
