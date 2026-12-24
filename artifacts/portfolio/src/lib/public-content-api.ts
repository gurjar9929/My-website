export type PublicContentType =
  | "projects"
  | "services"
  | "skills"
  | "testimonials";

export type PublicContentPage<T> = {
  items: T[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type PublicProject = {
  id: string;
  title: string;
  category: string;
  technologies: string[];
  thumbnailUrl: string | null;
  thumbnailAlt: string;
  liveUrl: string | null;
  sourceUrl: string | null;
};

export type PublicService = {
  id: string;
  title: string;
  description: string;
  features: string[];
  icon: string | null;
};

export type PublicSkill = {
  id: string;
  name: string;
  category: string;
  level: number;
  icon: string | null;
  imageUrl: string | null;
};

export type PublicTestimonial = {
  id: string;
  clientName: string;
  designation: string | null;
  company: string | null;
  reviewContent: string;
  imageUrl: string | null;
  imageAlt: string;
  rating: number;
  sortOrder: number;
};

export type PublicProfileStat = {
  label: string;
  value: number;
  icon: "coffee" | "check" | "users" | "trophy" | "award" | "briefcase" | "code" | "star";
};

export type PublicProfile = {
  name: string;
  professionalTitle: string;
  profileImageUrl: string | null;
  profileImageAlt: string;
  shortIntro: string;
  aboutHeadingLine1: string;
  aboutHeadingLine2: string;
  aboutDescription: string;
  experienceYears: number;
  stats: PublicProfileStat[];
  expertise: string[];
  resumeUrl: string | null;
  socialLinks: {
    github: string | null;
    linkedin: string | null;
    twitter: string | null;
    website: string | null;
    instagram: string | null;
  };
  availabilityStatus: {
    isAvailable: boolean;
    label: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isPublicProject(value: unknown): value is PublicProject {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.category === "string" &&
    Array.isArray(value.technologies) &&
    value.technologies.every((item) => typeof item === "string") &&
    isNullableString(value.thumbnailUrl) &&
    typeof value.thumbnailAlt === "string" &&
    isNullableString(value.liveUrl) &&
    isNullableString(value.sourceUrl)
  );
}

export function isPublicService(value: unknown): value is PublicService {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    Array.isArray(value.features) &&
    value.features.every((item) => typeof item === "string") &&
    isNullableString(value.icon)
  );
}

export function isPublicSkill(value: unknown): value is PublicSkill {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.category === "string" &&
    typeof value.level === "number" &&
    Number.isInteger(value.level) &&
    value.level >= 0 &&
    value.level <= 100 &&
    isNullableString(value.icon) &&
    isNullableString(value.imageUrl)
  );
}

export function isPublicTestimonial(value: unknown): value is PublicTestimonial {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.clientName === "string" &&
    value.clientName.trim().length >= 2 &&
    isNullableString(value.designation) &&
    isNullableString(value.company) &&
    typeof value.reviewContent === "string" &&
    value.reviewContent.trim().length >= 10 &&
    isNullableString(value.imageUrl) &&
    typeof value.imageAlt === "string" &&
    typeof value.rating === "number" &&
    Number.isInteger(value.rating) &&
    value.rating >= 1 &&
    value.rating <= 5 &&
    typeof value.sortOrder === "number" &&
    Number.isInteger(value.sortOrder) &&
    value.sortOrder >= 0
  );
}

const VALID_STAT_ICONS = new Set([
  "coffee",
  "check",
  "users",
  "trophy",
  "award",
  "briefcase",
  "code",
  "star",
]);

export function isPublicProfile(value: unknown): value is PublicProfile {
  if (!isRecord(value)) return false;
  if (
    typeof value.name !== "string" ||
    value.name.trim().length < 2 ||
    typeof value.professionalTitle !== "string" ||
    value.professionalTitle.trim().length < 2 ||
    !isNullableString(value.profileImageUrl) ||
    typeof value.profileImageAlt !== "string" ||
    typeof value.shortIntro !== "string" ||
    value.shortIntro.trim().length < 10 ||
    typeof value.aboutHeadingLine1 !== "string" ||
    typeof value.aboutHeadingLine2 !== "string" ||
    typeof value.aboutDescription !== "string" ||
    value.aboutDescription.trim().length < 20 ||
    typeof value.experienceYears !== "number" ||
    !Number.isInteger(value.experienceYears) ||
    value.experienceYears < 0 ||
    !Array.isArray(value.stats) ||
    !Array.isArray(value.expertise) ||
    !value.expertise.every((item) => typeof item === "string") ||
    !isNullableString(value.resumeUrl) ||
    !isRecord(value.socialLinks) ||
    !isRecord(value.availabilityStatus)
  ) {
    return false;
  }

  const statsValid = value.stats.every(
    (stat) =>
      isRecord(stat) &&
      typeof stat.label === "string" &&
      typeof stat.value === "number" &&
      Number.isInteger(stat.value) &&
      stat.value >= 0 &&
      typeof stat.icon === "string" &&
      VALID_STAT_ICONS.has(stat.icon),
  );
  if (!statsValid) return false;

  const links = value.socialLinks;
  if (
    !isNullableString(links.github) ||
    !isNullableString(links.linkedin) ||
    !isNullableString(links.twitter) ||
    !isNullableString(links.website) ||
    !isNullableString(links.instagram)
  ) {
    return false;
  }

  const avail = value.availabilityStatus;
  return typeof avail.isAvailable === "boolean" && typeof avail.label === "string";
}

export async function fetchPublicProfile(
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<PublicProfile | null> {
  let response: Response;
  try {
    response = await fetcher(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/content/profile`,
      { method: "GET" },
    );
  } catch {
    throw new Error("Unable to load profile content.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error("Profile content is temporarily unavailable.");
  }
  if (!isRecord(body) || !("profile" in body)) {
    throw new Error("The portfolio service returned invalid profile content.");
  }
  if (body.profile === null) {
    return null;
  }
  if (!isPublicProfile(body.profile)) {
    throw new Error("The portfolio service returned invalid profile content.");
  }
  return body.profile;
}

export async function fetchPublicContent<T>(
  type: PublicContentType,
  isItem: (value: unknown) => value is T,
  apiBaseUrl = "",
  fetcher: typeof fetch = fetch,
): Promise<T[]> {
  let response: Response;
  try {
    response = await fetcher(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/content/${type}?pageSize=100`,
      { method: "GET" },
    );
  } catch {
    throw new Error("Unable to load portfolio content.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error("Portfolio content is temporarily unavailable.");
  }
  if (typeof body !== "object" || body === null || !("items" in body)) {
    throw new Error("The portfolio service returned invalid content.");
  }
  const items = body.items;
  if (!Array.isArray(items) || !items.every(isItem)) {
    throw new Error("The portfolio service returned invalid content.");
  }
  return items;
}
