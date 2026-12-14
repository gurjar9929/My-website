import { z } from "zod";

export const profileStatIconValues = [
  "coffee",
  "check",
  "users",
  "trophy",
  "award",
  "briefcase",
  "code",
  "star",
] as const;

export type ProfileStatIcon = (typeof profileStatIconValues)[number];

export type ProfileStat = {
  label: string;
  value: number;
  icon: ProfileStatIcon;
};

export type ProfileSocialLinks = {
  github: string | null;
  linkedin: string | null;
  twitter: string | null;
  website: string | null;
  instagram: string | null;
};

export type ProfileAvailabilityStatus = {
  isAvailable: boolean;
  label: string;
};

export type AdminProfileInput = {
  name: string;
  professionalTitle: string;
  profileImageMediaId: string | null;
  shortIntro: string;
  aboutHeadingLine1: string;
  aboutHeadingLine2: string;
  aboutDescription: string;
  experienceYears: number;
  stats: ProfileStat[];
  expertise: string[];
  resumeUrl: string | null;
  socialLinks: ProfileSocialLinks;
  availabilityStatus: ProfileAvailabilityStatus;
  isPublished: boolean;
};

export type AdminProfileRecord = AdminProfileInput & {
  profileImage: {
    id: string;
    altText: string | null;
    mimeType: string;
    url: string;
  } | null;
  updatedAt: string;
};

const nullableUrlSchema = z.string().nullable();

const adminProfileRecordSchema = z.object({
  name: z.string(),
  professionalTitle: z.string(),
  profileImageMediaId: z.string().nullable(),
  profileImage: z
    .object({
      id: z.string(),
      altText: z.string().nullable(),
      mimeType: z.string(),
      url: z.string(),
    })
    .nullable(),
  shortIntro: z.string(),
  aboutHeadingLine1: z.string(),
  aboutHeadingLine2: z.string(),
  aboutDescription: z.string(),
  experienceYears: z.number().int().min(0),
  stats: z.array(
    z.object({
      label: z.string(),
      value: z.number().int().min(0),
      icon: z.enum(profileStatIconValues),
    }),
  ),
  expertise: z.array(z.string()),
  resumeUrl: nullableUrlSchema,
  socialLinks: z.object({
    github: nullableUrlSchema,
    linkedin: nullableUrlSchema,
    twitter: nullableUrlSchema,
    website: nullableUrlSchema,
    instagram: nullableUrlSchema,
  }),
  availabilityStatus: z.object({
    isAvailable: z.boolean(),
    label: z.string(),
  }),
  isPublished: z.boolean(),
  updatedAt: z.string(),
});

const adminProfileResponseSchema = z.object({
  profile: adminProfileRecordSchema.nullable(),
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

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateAdminProfileForm(
  input: AdminProfileInput,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    errors.name = "Name must be between 2 and 120 characters.";
  }

  const title = input.professionalTitle.trim();
  if (title.length < 2 || title.length > 160) {
    errors.professionalTitle =
      "Professional title must be between 2 and 160 characters.";
  }

  const intro = input.shortIntro.trim();
  if (intro.length < 10 || intro.length > 500) {
    errors.shortIntro =
      "Short introduction must be between 10 and 500 characters.";
  }

  const description = input.aboutDescription.trim();
  if (description.length < 20 || description.length > 10_000) {
    errors.aboutDescription =
      "Detailed About description must be at least 20 characters.";
  }

  if (
    !Number.isInteger(input.experienceYears) ||
    input.experienceYears < 0 ||
    input.experienceYears > 80
  ) {
    errors.experienceYears =
      "Years of experience must be a whole number between 0 and 80.";
  }

  if (input.availabilityStatus.label.trim().length < 1) {
    errors.availabilityLabel = "Availability label is required.";
  }

  if (input.stats.length > 6) {
    errors.stats = "You can add up to 6 statistics.";
  } else {
    input.stats.forEach((stat, index) => {
      if (stat.label.trim().length < 1 || stat.label.trim().length > 60) {
        errors[`stat-${index}-label`] =
          "Stat label must be between 1 and 60 characters.";
      }
      if (!Number.isInteger(stat.value) || stat.value < 0) {
        errors[`stat-${index}-value`] =
          "Stat value must be a non-negative whole number.";
      }
    });
  }

  const urlChecks: Array<[string, string | null | undefined, string]> = [
    ["resumeUrl", input.resumeUrl, "Resume/CV URL"],
    ["socialGithub", input.socialLinks.github, "GitHub URL"],
    ["socialLinkedin", input.socialLinks.linkedin, "LinkedIn URL"],
    ["socialTwitter", input.socialLinks.twitter, "Twitter/X URL"],
    ["socialWebsite", input.socialLinks.website, "Website URL"],
    ["socialInstagram", input.socialLinks.instagram, "Instagram URL"],
  ];

  for (const [key, value, label] of urlChecks) {
    const trimmed = value?.trim() ?? "";
    if (trimmed && !isValidHttpUrl(trimmed)) {
      errors[key] = `${label} must be a valid HTTP or HTTPS URL.`;
    }
  }

  return errors;
}

export async function fetchAdminProfile(
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminProfileRecord | null> {
  let response: Response;
  try {
    response = await fetcher(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/profile`,
      { method: "GET", credentials: "include" },
    );
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "Unable to load profile settings.");
  }

  const parsed = adminProfileResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("The admin service returned an invalid profile payload.");
  }
  return parsed.data.profile;
}

export async function saveAdminProfile(
  input: AdminProfileInput,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<AdminProfileRecord> {
  let response: Response;
  try {
    response = await fetcher(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/profile`,
      {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "Unable to save profile settings.");
  }

  const parsed = adminProfileResponseSchema.safeParse(body);
  if (!parsed.success || !parsed.data.profile) {
    throw new Error("The admin service returned an invalid profile response.");
  }
  return parsed.data.profile;
}
