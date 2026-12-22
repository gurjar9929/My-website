import { useEffect, useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { ArticleBody } from "@/lib/article-body";
import {
  fetchPublicArticle,
  fetchPublicArticles,
  PublicArticleNotFoundError,
  type PublicArticle,
  type PublicArticleSummary,
} from "@/lib/public-articles-api";
import {
  canonicalUrlForPath,
  createArticleMetadata,
  createBlogListingMetadata,
  createNotFoundMetadata,
  createUnavailableMetadata,
  usePublicPageMetadata,
} from "@/lib/public-article-seo";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";

type ArticleState =
  | { status: "loading"; slug: string }
  | { status: "ready"; slug: string; article: PublicArticle }
  | { status: "not-found"; slug: string }
  | { status: "error"; slug: string; message: string };

type RelatedState =
  | { status: "idle" | "loading" }
  | { status: "ready"; articles: PublicArticleSummary[] }
  | { status: "error" };

function resolveImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (!url.startsWith("/") || !apiBaseUrl) return url;
  return `${apiBaseUrl.replace(/\/+$/, "")}${url}`;
}

function formatPublishedDate(value: string | null): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}

export default function BlogArticlePage() {
  const [, routeParams] = useRoute("/blog/:slug");
  const slug = routeParams?.slug ?? "";
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<ArticleState>({
    status: "loading",
    slug,
  });
  const article =
    state.status === "ready" && state.slug === slug ? state.article : null;

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading", slug });
    void fetchPublicArticle(slug, apiBaseUrl, fetch, controller.signal)
      .then((item) => setState({ status: "ready", slug, article: item }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof PublicArticleNotFoundError) {
          setState({ status: "not-found", slug });
        } else {
          setState({
            status: "error",
            slug,
            message:
              error instanceof Error
                ? error.message
                : "Published articles are temporarily unavailable.",
          });
        }
      });
    return () => controller.abort();
  }, [slug, retry]);

  const [related, setRelated] = useState<RelatedState>({ status: "idle" });
  useEffect(() => {
    if (!article?.category) {
      setRelated({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    setRelated({ status: "loading" });
    void fetchPublicArticles(
      { page: 1, pageSize: 4, search: "", category: article.category },
      apiBaseUrl,
      fetch,
      controller.signal,
    )
      .then((result) =>
        setRelated({
          status: "ready",
          articles: result.items
            .filter((item) => item.slug !== article.slug)
            .slice(0, 3),
        }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setRelated({ status: "error" });
      });
    return () => controller.abort();
  }, [article]);

  const metadata = useMemo(() => {
    const path = `/blog/${encodeURIComponent(slug)}`;
    const canonical = canonicalUrlForPath(
      window.location.origin,
      import.meta.env.BASE_URL,
      path,
    );
    if (state.slug === slug && state.status === "not-found") {
      return createNotFoundMetadata(canonical);
    }
    if (article) {
      return createArticleMetadata(
        article,
        canonical,
        resolveImageUrl(article.coverImageUrl) ?? undefined,
      );
    }
    if (state.slug === slug && state.status === "error") {
      return createUnavailableMetadata(canonical);
    }
    return createBlogListingMetadata(canonical);
  }, [article, slug, state]);
  usePublicPageMetadata(metadata);

  const date = article ? formatPublishedDate(article.publishedAt) : null;
  const coverImage = article
    ? resolveImageUrl(article.coverImageUrl)
    : null;

  return (
    <div className="public-blog min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="public-article">
        {state.status === "loading" && state.slug === slug && (
          <div className="public-article__state" role="status" aria-live="polite">
            <span className="public-blog__spinner" aria-hidden="true" />
            Loading article…
          </div>
        )}

        {state.status === "error" && state.slug === slug && (
          <section className="public-article__state" role="alert">
            <p className="public-blog__eyebrow">Something went wrong</p>
            <h1>We couldn’t load this article.</h1>
            <p>{state.message}</p>
            <div className="public-article__actions">
              <button
                className="public-blog__filter-button"
                type="button"
                onClick={() => setRetry((value) => value + 1)}
              >
                Try again
              </button>
              <Link className="public-blog__text-button" href="/blog">
                Back to Blog
              </Link>
            </div>
          </section>
        )}

        {state.status === "not-found" && state.slug === slug && (
          <section className="public-article__state">
            <p className="public-blog__eyebrow">404 · Not found</p>
            <h1>This published article isn’t available.</h1>
            <p>It may have moved or is no longer published.</p>
            <Link className="public-blog__filter-button" href="/blog">
              <ArrowLeft aria-hidden="true" size={16} />
              Back to Blog
            </Link>
          </section>
        )}

        {article && (
          <article>
            <header className="public-article__header">
              <div className="public-blog__container">
                <Link href="/blog" className="public-blog__back-link">
                  <ArrowLeft aria-hidden="true" size={16} />
                  Back to Blog
                </Link>
                <div className="public-article__meta">
                  {article.category && (
                    <span className="public-blog__category-label">
                      {article.category}
                    </span>
                  )}
                  {date && (
                    <span className="public-blog__date">
                      <CalendarDays aria-hidden="true" size={15} />
                      <time dateTime={article.publishedAt ?? undefined}>{date}</time>
                    </span>
                  )}
                </div>
                <h1>{article.title}</h1>
                <p className="public-article__excerpt">{article.excerpt}</p>
              </div>
            </header>

            <div className="public-blog__container">
              {coverImage && (
                <figure className="public-article__cover">
                  <img
                    src={coverImage}
                    alt={article.coverImageAlt || article.title}
                    fetchPriority="high"
                    onError={(event) => {
                      event.currentTarget.hidden = true;
                    }}
                  />
                </figure>
              )}

              <div className="public-article__content">
                <ArticleBody content={article.content} />
                {article.tags.length > 0 && (
                  <div className="public-article__tags" aria-label="Article tags">
                    {article.tags.map((tag) => (
                      <span className="public-article__tag" key={tag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <Link href="/blog" className="public-article__back-bottom">
                  <ArrowLeft aria-hidden="true" size={16} />
                  All articles
                </Link>
              </div>
            </div>
          </article>
        )}

        {article && related.status !== "idle" && (
          <section className="public-article__related">
            <div className="public-blog__container">
              <div className="public-article__related-heading">
                <div>
                  <p className="public-blog__eyebrow">Keep reading</p>
                  <h2>Related articles</h2>
                </div>
                <Link href="/blog" className="public-article__all-link">
                  All articles <ArrowRight aria-hidden="true" size={16} />
                </Link>
              </div>
              {related.status === "loading" && (
                <p className="public-article__related-state" role="status">
                  Loading related articles…
                </p>
              )}
              {related.status === "error" && (
                <p className="public-article__related-state" role="status">
                  Related articles are temporarily unavailable.
                </p>
              )}
              {related.status === "ready" && related.articles.length > 0 && (
                <div className="public-blog__grid public-blog__grid--related">
                  {related.articles.map((item) => (
                    <Link
                      className="public-blog__related-card"
                      href={`/blog/${encodeURIComponent(item.slug)}`}
                      key={item.id}
                    >
                      <span className="public-blog__category-label">
                        {item.category}
                      </span>
                      <h3>{item.title}</h3>
                      <span className="public-blog__read-link">
                        Read article <ArrowRight aria-hidden="true" size={16} />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
