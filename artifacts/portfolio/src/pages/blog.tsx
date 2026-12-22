import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CalendarDays, Search } from "lucide-react";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import {
  fetchPublicArticles,
  type PublicArticlePage,
} from "@/lib/public-articles-api";
import {
  canonicalUrlForPath,
  createBlogListingMetadata,
  usePublicPageMetadata,
} from "@/lib/public-article-seo";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
const pageSize = 9;

function resolveImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (!url.startsWith("/") || !apiBaseUrl) return url;
  return `${apiBaseUrl.replace(/\/+$/, "")}${url}`;
}

function formatPublishedDate(value: string | null): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export default function BlogPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [categoryInput, setCategoryInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "ready"; data: PublicArticlePage }
    | { status: "error"; message: string }
  >({ status: "loading" });

  const metadata = useMemo(() => {
    const canonical = canonicalUrlForPath(
      window.location.origin,
      import.meta.env.BASE_URL,
      "/blog",
    );
    return createBlogListingMetadata(canonical);
  }, []);
  usePublicPageMetadata(metadata);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    void fetchPublicArticles(
      { page, pageSize, search, category },
      apiBaseUrl,
      fetch,
      controller.signal,
    )
      .then((data) => setState({ status: "ready", data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "Published articles are temporarily unavailable.",
          });
        }
      });
    return () => controller.abort();
  }, [page, search, category, retry]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
    setCategory(categoryInput.trim());
  };

  const data = state.status === "ready" ? state.data : null;

  return (
    <div className="public-blog min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        <section className="public-blog__hero">
          <div className="public-blog__container">
            <Link href="/" className="public-blog__back-link">
              <ArrowLeft aria-hidden="true" size={16} />
              Back to portfolio
            </Link>
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="public-blog__intro"
            >
              <p className="public-blog__eyebrow">The Journal</p>
              <h1>Ideas for thoughtful digital experiences.</h1>
              <p className="public-blog__lede">
                Articles on web design, development, and the details that make
                digital products feel considered.
              </p>
            </motion.div>

            <form className="public-blog__filters" onSubmit={handleSearch}>
              <label className="public-blog__search">
                <span className="sr-only">Search articles</span>
                <Search aria-hidden="true" size={18} />
                <input
                  type="search"
                  placeholder="Search articles"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </label>
              <label className="public-blog__category">
                <span className="sr-only">Filter by category</span>
                <input
                  list="public-blog-categories"
                  placeholder="All categories"
                  value={categoryInput}
                  onChange={(event) => setCategoryInput(event.target.value)}
                />
                <datalist id="public-blog-categories">
                  {Array.from(
                    new Set((data?.items ?? []).map((item) => item.category)),
                  )
                    .filter(Boolean)
                    .map((item) => (
                      <option key={item} value={item} />
                    ))}
                </datalist>
              </label>
              <button className="public-blog__filter-button" type="submit">
                Search
              </button>
            </form>
          </div>
        </section>

        <section className="public-blog__listing" aria-label="Articles">
          <div className="public-blog__container">
            {state.status === "loading" && (
              <div className="public-blog__state" role="status" aria-live="polite">
                <span className="public-blog__spinner" aria-hidden="true" />
                Loading articles…
              </div>
            )}

            {state.status === "error" && (
              <div className="public-blog__state public-blog__state--error" role="alert">
                <h2>Articles are unavailable right now</h2>
                <p>{state.message}</p>
                <button
                  className="public-blog__filter-button"
                  onClick={() => setRetry((value) => value + 1)}
                  type="button"
                >
                  Try again
                </button>
              </div>
            )}

            {state.status === "ready" && data?.items.length === 0 && (
              <div className="public-blog__state">
                <h2>No published articles found</h2>
                <p>
                  {search || category
                    ? "Try a different search or category."
                    : "Published articles will appear here."}
                </p>
                {(search || category) && (
                  <button
                    className="public-blog__text-button"
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setSearchInput("");
                      setCategory("");
                      setCategoryInput("");
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {state.status === "ready" && data && data.items.length > 0 && (
              <>
                <div className="public-blog__grid">
                  {data.items.map((article, index) => {
                    const imageUrl = resolveImageUrl(article.coverImageUrl);
                    const date = formatPublishedDate(article.publishedAt);
                    return (
                      <motion.article
                        key={article.id}
                        className="public-blog__card"
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: index * 0.04 }}
                      >
                        <Link
                          href={`/blog/${encodeURIComponent(article.slug)}`}
                          className="public-blog__card-link"
                          aria-label={`Read ${article.title}`}
                        >
                          <div className="public-blog__cover">
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={article.coverImageAlt || article.title}
                                loading="lazy"
                                onError={(event) => {
                                  event.currentTarget.hidden = true;
                                }}
                              />
                            ) : (
                              <span aria-hidden="true" className="public-blog__cover-mark">
                                RG
                              </span>
                            )}
                          </div>
                          <div className="public-blog__card-content">
                            <div className="public-blog__meta">
                              {article.category && (
                                <span className="public-blog__category-label">
                                  {article.category}
                                </span>
                              )}
                              {date && (
                                <span className="public-blog__date">
                                  <CalendarDays aria-hidden="true" size={14} />
                                  <time dateTime={article.publishedAt ?? undefined}>
                                    {date}
                                  </time>
                                </span>
                              )}
                            </div>
                            <h2>{article.title}</h2>
                            <p>{article.excerpt}</p>
                            <span className="public-blog__read-link">
                              Read article <ArrowRight aria-hidden="true" size={16} />
                            </span>
                          </div>
                        </Link>
                      </motion.article>
                    );
                  })}
                </div>

                {data.pagination.totalPages > 1 && (
                  <nav className="public-blog__pagination" aria-label="Article pages">
                    <button
                      className="public-blog__page-button"
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                    >
                      <ArrowLeft aria-hidden="true" size={16} />
                      Previous
                    </button>
                    <span>
                      Page {data.pagination.page} of {data.pagination.totalPages}
                    </span>
                    <button
                      className="public-blog__page-button"
                      type="button"
                      disabled={page >= data.pagination.totalPages}
                      onClick={() =>
                        setPage((value) =>
                          Math.min(data.pagination.totalPages, value + 1),
                        )
                      }
                    >
                      Next
                      <ArrowRight aria-hidden="true" size={16} />
                    </button>
                  </nav>
                )}
              </>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
