import { useEffect } from "react";
import type { PublicArticle } from "./public-articles-api.ts";

export type PublicPageMetadata = {
  title: string;
  description: string;
  canonicalUrl: string;
  openGraphType: "website" | "article";
  imageUrl?: string;
  publishedTime?: string;
  robots?: string;
  structuredData?: Record<string, unknown>;
};

export function canonicalUrlForPath(
  origin: string,
  basePath: string,
  pathname: string,
): string {
  const base = basePath
    .split("/")
    .filter(Boolean)
    .join("/");
  const path = pathname.split("/").filter(Boolean).join("/");
  return new URL(`/${[base, path].filter(Boolean).join("/")}`, origin).toString();
}

export function createBlogListingMetadata(canonicalUrl: string): PublicPageMetadata {
  return {
    title: "Blog | Rahul Gurjar",
    description:
      "Explore articles and ideas on web design, development, and digital experiences.",
    canonicalUrl,
    openGraphType: "website",
  };
}

export function createArticleMetadata(
  article: PublicArticle,
  canonicalUrl: string,
  imageUrl?: string,
): PublicPageMetadata {
  const description = article.seoDescription?.trim() || article.excerpt;
  const publishedTime =
    article.publishedAt && Number.isFinite(Date.parse(article.publishedAt))
      ? new Date(article.publishedAt).toISOString()
      : undefined;
  const structuredData =
    publishedTime && article.title.trim()
      ? {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: article.title,
          description,
          datePublished: publishedTime,
          mainEntityOfPage: canonicalUrl,
          ...(imageUrl ? { image: [imageUrl] } : {}),
        }
      : undefined;

  return {
    title: `${article.seoTitle?.trim() || article.title} | Rahul Gurjar`,
    description,
    canonicalUrl,
    openGraphType: "article",
    ...(imageUrl ? { imageUrl } : {}),
    ...(publishedTime ? { publishedTime } : {}),
    ...(structuredData ? { structuredData } : {}),
  };
}

export function createNotFoundMetadata(canonicalUrl: string): PublicPageMetadata {
  return {
    title: "Article not found | Rahul Gurjar",
    description: "The requested published article could not be found.",
    canonicalUrl,
    openGraphType: "website",
    robots: "noindex, nofollow",
  };
}

export function createUnavailableMetadata(
  canonicalUrl: string,
): PublicPageMetadata {
  return {
    title: "Article temporarily unavailable | Rahul Gurjar",
    description: "The published article could not be loaded right now.",
    canonicalUrl,
    openGraphType: "website",
    robots: "noindex, nofollow",
  };
}

type ManagedAttribute = {
  element: Element;
  name: string;
  previousValue: string | null;
  created: boolean;
};

function manageMeta(
  attribute: "name" | "property",
  key: string,
  content: string,
): ManagedAttribute {
  let element = document.head.querySelector(
    `meta[${attribute}="${key}"]`,
  );
  const created = !element;
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  const previousValue = element.getAttribute("content");
  element.setAttribute("content", content);
  return { element, name: "content", previousValue, created };
}

function manageCanonical(url: string): ManagedAttribute {
  let element = document.head.querySelector('link[rel="canonical"]');
  const created = !element;
  if (!element) {
    element = document.createElement("link");
    element.setAttribute("rel", "canonical");
    document.head.appendChild(element);
  }
  const previousValue = element.getAttribute("href");
  element.setAttribute("href", url);
  return { element, name: "href", previousValue, created };
}

function restoreAttribute(managed: ManagedAttribute) {
  if (managed.created) {
    managed.element.remove();
  } else if (managed.previousValue === null) {
    managed.element.removeAttribute(managed.name);
  } else {
    managed.element.setAttribute(managed.name, managed.previousValue);
  }
}

export function usePublicPageMetadata(metadata: PublicPageMetadata) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = metadata.title;

    const managed = [
      manageMeta("name", "description", metadata.description),
      manageMeta("name", "robots", metadata.robots ?? "index, follow"),
      manageMeta("property", "og:title", metadata.title),
      manageMeta("property", "og:description", metadata.description),
      manageMeta("property", "og:type", metadata.openGraphType),
      manageMeta("property", "og:url", metadata.canonicalUrl),
      manageMeta("name", "twitter:card", metadata.imageUrl ? "summary_large_image" : "summary"),
      ...(metadata.imageUrl
        ? [
            manageMeta("property", "og:image", metadata.imageUrl),
            manageMeta("name", "twitter:image", metadata.imageUrl),
          ]
        : []),
      ...(metadata.publishedTime
        ? [manageMeta("property", "article:published_time", metadata.publishedTime)]
        : []),
      manageCanonical(metadata.canonicalUrl),
    ];

    const previousSchema = document.head.querySelector(
      'script[data-public-article-schema="true"]',
    );
    const schemaScript = previousSchema ?? document.createElement("script");
    const previousSchemaText = previousSchema?.textContent ?? null;
    if (metadata.structuredData) {
      schemaScript.setAttribute("type", "application/ld+json");
      schemaScript.setAttribute("data-public-article-schema", "true");
      schemaScript.textContent = JSON.stringify(metadata.structuredData);
      if (!previousSchema) document.head.appendChild(schemaScript);
    } else if (previousSchema) {
      previousSchema.remove();
    }

    return () => {
      document.title = previousTitle;
      managed.reverse().forEach(restoreAttribute);
      if (metadata.structuredData) {
        if (previousSchema) {
          schemaScript.textContent = previousSchemaText;
        } else {
          schemaScript.remove();
        }
      }
    };
  }, [metadata]);
}
