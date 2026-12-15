import type { PublicTestimonial } from "./public-content-api";

export type TestimonialCard = {
  id: string;
  quote: string;
  name: string;
  role: string;
  initials: string;
  imageUrl: string | null;
  imageAlt: string;
  rating: number;
};

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function resolveTestimonials(
  items: readonly PublicTestimonial[] | null,
  fallback: TestimonialCard[],
): TestimonialCard[] {
  if (!items?.length) return fallback;

  return items.map((item) => ({
    id: item.id,
    quote: item.reviewContent,
    name: item.clientName,
    role: [item.designation, item.company].filter(Boolean).join(", "),
    initials: initials(item.clientName),
    imageUrl: item.imageUrl,
    imageAlt: item.imageAlt,
    rating: item.rating,
  }));
}
