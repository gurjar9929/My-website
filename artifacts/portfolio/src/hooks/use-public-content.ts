import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchPublicContent,
  fetchPublicProfile,
  isPublicProject,
  isPublicService,
  isPublicSkill,
  isPublicTestimonial,
  type PublicContentType,
  type PublicProfile,
  type PublicProject,
  type PublicService,
  type PublicSkill,
  type PublicTestimonial,
} from "@/lib/public-content-api";

type PublicContentState<T> =
  | { status: "loading"; items: [] }
  | { status: "ready"; items: T[] }
  | { status: "error"; items: []; message: string };
type PublicContentResult<T> = PublicContentState<T> & {
  retry: () => void;
};

type PublicItem =
  | PublicProject
  | PublicService
  | PublicSkill
  | PublicTestimonial;

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";

function absoluteMediaUrl(url: string): string {
  if (!url.startsWith("/") || !apiBaseUrl) return url;
  return `${apiBaseUrl.replace(/\/+$/, "")}${url}`;
}

export function usePublicContent(
  type: "projects",
): PublicContentResult<PublicProject>;
export function usePublicContent(
  type: "services",
): PublicContentResult<PublicService>;
export function usePublicContent(
  type: "skills",
): PublicContentResult<PublicSkill>;
export function usePublicContent(
  type: "testimonials",
): PublicContentResult<PublicTestimonial>;
export function usePublicContent(
  type: PublicContentType,
): PublicContentResult<PublicItem> {
  const [state, setState] = useState<PublicContentState<PublicItem>>({
    status: "loading",
    items: [],
  });
  const [retryVersion, setRetryVersion] = useState(0);
  const retry = useCallback(() => {
    setRetryVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setState({ status: "loading", items: [] });
    const request =
      type === "projects"
        ? fetchPublicContent(type, isPublicProject, apiBaseUrl)
        : type === "services"
          ? fetchPublicContent(type, isPublicService, apiBaseUrl)
          : type === "skills"
            ? fetchPublicContent(type, isPublicSkill, apiBaseUrl)
            : fetchPublicContent(type, isPublicTestimonial, apiBaseUrl);
    void request
      .then((items) => {
        if (active) {
          const normalizedItems = items.map((item) => {
            if (
              type === "projects" &&
              "thumbnailUrl" in item &&
              typeof item.thumbnailUrl === "string"
            ) {
              return { ...item, thumbnailUrl: absoluteMediaUrl(item.thumbnailUrl) };
            }
            if (
              (type === "skills" || type === "testimonials") &&
              "imageUrl" in item &&
              typeof item.imageUrl === "string"
            ) {
              return { ...item, imageUrl: absoluteMediaUrl(item.imageUrl) };
            }
            return item;
          });
          setState({ status: "ready", items: normalizedItems });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            items: [],
            message:
              error instanceof Error
                ? error.message
                : "Portfolio content is temporarily unavailable.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [retryVersion, type]);

  return { ...state, retry };
}

export function usePublicProfile() {
  return useQuery<PublicProfile | null>({
    queryKey: ["public-profile"],
    queryFn: async () => {
      const profile = await fetchPublicProfile(apiBaseUrl);
      if (!profile) return null;
      return {
        ...profile,
        profileImageUrl: profile.profileImageUrl
          ? absoluteMediaUrl(profile.profileImageUrl)
          : null,
      };
    },
    staleTime: 60_000,
    retry: false,
  });
}
