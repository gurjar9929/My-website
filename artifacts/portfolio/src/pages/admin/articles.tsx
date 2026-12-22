import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  ImagePlus,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { AdminRouteGuard } from "@/components/admin/admin-route-guard";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import {
  deleteAdminArticle,
  fetchAdminArticle,
  fetchAdminArticles,
  saveAdminArticle,
  slugifyArticleTitle,
  validateArticleForm,
  type AdminArticle,
  type ArticleFieldErrors,
  type ArticleFormValues,
  type ArticleStatus,
} from "@/lib/admin-articles-api";
import { uploadAdminImage } from "@/lib/admin-content-api";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";

const emptyForm: ArticleFormValues = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  category: "",
  tags: "",
  seoTitle: "",
  seoDescription: "",
  displayOrder: "0",
};

function mediaUrl(value: string): string {
  if (!value.startsWith("/") || !apiBaseUrl) return value;
  return `${apiBaseUrl.replace(/\/+$/, "")}${value}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function statusLabel(status: ArticleStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formValuesFromArticle(article: AdminArticle): ArticleFormValues {
  return {
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    content: article.content,
    category: article.category,
    tags: article.tags.join(", "),
    seoTitle: article.seoTitle ?? "",
    seoDescription: article.seoDescription ?? "",
    displayOrder: String(article.displayOrder),
  };
}

function ArticleManagementContent() {
  const { state } = useAdminAuth();
  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | ArticleStatus>("all");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [editingArticle, setEditingArticle] = useState<AdminArticle | null>(null);
  const [form, setForm] = useState<ArticleFormValues>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<ArticleFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);

  const loadArticles = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setLoadError("");
      try {
        const result = await fetchAdminArticles(
          { page, pageSize: 10, search, status },
          apiBaseUrl,
          (input, init) => fetch(input, { ...init, signal }),
        );
        setArticles(result.items);
        setPagination(result.pagination);
      } catch (error) {
        if (signal.aborted) return;
        setLoadError(
          error instanceof Error ? error.message : "Unable to load articles.",
        );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [page, refresh, search, status],
  );

  useEffect(() => {
    if (state.status !== "authenticated") return;
    const controller = new AbortController();
    void loadArticles(controller.signal);
    return () => controller.abort();
  }, [loadArticles, state.status]);

  function clearCoverPreview() {
    if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    setCoverPreview("");
    setCoverFile(null);
    setCoverMediaId(null);
  }

  function openCreateForm() {
    setEditingArticle(null);
    setForm(emptyForm);
    setFieldErrors({});
    setFormError("");
    setCoverMediaId(null);
    setCoverPreview("");
    setCoverFile(null);
    setSlugTouched(false);
    setFormLoading(false);
    setFormOpen(true);
  }

  async function openEditForm(article: AdminArticle) {
    setEditingArticle(article);
    setFormError("");
    setFieldErrors({});
    setCoverFile(null);
    setCoverMediaId(article.coverMediaId);
    setCoverPreview(article.coverImage ? mediaUrl(article.coverImage.url) : "");
    setForm(formValuesFromArticle(article));
    setSlugTouched(true);
    setFormOpen(true);
    setFormLoading(true);
    try {
      const current = await fetchAdminArticle(article.id, apiBaseUrl);
      setEditingArticle(current);
      setCoverMediaId(current.coverMediaId);
      setCoverPreview(
        current.coverImage ? mediaUrl(current.coverImage.url) : "",
      );
      setForm(formValuesFromArticle(current));
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Unable to load this article.",
      );
    } finally {
      setFormLoading(false);
    }
  }

  function closeForm() {
    if (saving) return;
    clearCoverPreview();
    setFormOpen(false);
    setEditingArticle(null);
    setFieldErrors({});
    setFormError("");
  }

  function updateField<K extends keyof ArticleFormValues>(
    name: K,
    value: ArticleFormValues[K],
  ) {
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "title" && !slugTouched) {
        next.slug = slugifyArticleTitle(String(value));
      }
      return next;
    });
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[name];
      if (name === "title" && !slugTouched) delete next.slug;
      return next;
    });
    setFormError("");
    setSuccessMessage("");
  }

  function handleCoverChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      setFormError("Choose a PNG, JPEG, or WebP cover image up to 5 MB.");
      event.currentTarget.value = "";
      return;
    }
    if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    setFormError("");
    setCoverFile(file);
    setCoverMediaId(null);
    setCoverPreview(URL.createObjectURL(file));
    event.currentTarget.value = "";
  }

  async function handleSave(
    intent: "draft" | "publish" | "update",
  ) {
    if (saving || formLoading) return;
    const targetStatus: ArticleStatus =
      intent === "draft"
        ? "draft"
        : intent === "publish"
          ? "published"
          : editingArticle?.status ?? "draft";
    const errors = validateArticleForm(form, targetStatus);
    setFieldErrors(errors);
    setFormError("");
    if (Object.keys(errors).length > 0) {
      setFormError("Review the highlighted fields before saving.");
      return;
    }

    setSaving(true);
    try {
      let finalCoverMediaId = coverMediaId;
      if (coverFile) {
        const uploaded = await uploadAdminImage(
          coverFile,
          form.title.trim(),
          apiBaseUrl,
        );
        finalCoverMediaId = uploaded.id;
      }

      await saveAdminArticle(
        editingArticle?.id ?? null,
        {
          title: form.title.trim(),
          slug: form.slug.trim(),
          excerpt: form.excerpt.trim(),
          content: form.content.trim(),
          category: form.category.trim(),
          tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
          coverMediaId: finalCoverMediaId,
          seoTitle: form.seoTitle.trim() || null,
          seoDescription: form.seoDescription.trim() || null,
          displayOrder: Number(form.displayOrder),
          status: targetStatus,
        },
        apiBaseUrl,
      );
      clearCoverPreview();
      setFormOpen(false);
      setEditingArticle(null);
      setSuccessMessage(
        targetStatus === "published"
          ? "Article published successfully."
          : targetStatus === "draft"
            ? "Draft saved successfully."
            : "Article updated successfully.",
      );
      setRefresh((value) => value + 1);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to save this article.";
      setFormError(message);
      if (/slug.*already exists|already exists.*slug/i.test(message)) {
        setFieldErrors((current) => ({
          ...current,
          slug: "This slug is already in use. Choose a unique slug.",
        }));
      }
      if (error && typeof error === "object" && "fieldErrors" in error) {
        const apiFieldErrors = error.fieldErrors;
        if (
          typeof apiFieldErrors === "object" &&
          apiFieldErrors !== null &&
          !Array.isArray(apiFieldErrors)
        ) {
          const validatedErrors: ArticleFieldErrors = {};
          for (const [field, message] of Object.entries(apiFieldErrors)) {
            if (typeof message === "string") validatedErrors[field] = message;
          }
          setFieldErrors((current) => ({
            ...current,
            ...validatedErrors,
          }));
        }
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(article: AdminArticle) {
    if (
      !window.confirm(
        `Delete "${article.title}"? This action cannot be undone.`,
      )
    ) {
      return;
    }
    setDeletingId(article.id);
    setLoadError("");
    try {
      await deleteAdminArticle(article.id, apiBaseUrl);
      setSuccessMessage("Article deleted.");
      if (articles.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        setRefresh((value) => value + 1);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Unable to delete this article.",
      );
    } finally {
      setDeletingId("");
    }
  }

  if (state.status !== "authenticated") return null;

  return (
    <AdminLayout user={state.user}>
      <div className="admin-content-page__heading admin-articles__heading">
        <div>
          <p className="admin-dashboard__eyebrow">Portfolio content</p>
          <h1 className="admin-dashboard__title">Blog / Articles</h1>
          <p className="admin-dashboard__description">
            Write, organize, and publish articles for your portfolio.
          </p>
        </div>
        <button
          className="admin-button admin-button--primary"
          onClick={openCreateForm}
          type="button"
        >
          <Plus aria-hidden="true" />
          New article
        </button>
      </div>

      {successMessage && (
        <div className="admin-alert admin-alert--success" role="status">
          {successMessage}
        </div>
      )}

      <section className="admin-panel admin-content-panel admin-articles__panel">
        <div className="admin-content-toolbar">
          <label className="admin-content-search">
            <Search aria-hidden="true" />
            <span className="admin-sr-only">Search articles</span>
            <input
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Search articles…"
              type="search"
              value={search}
            />
          </label>
          <label className="admin-content-filter">
            <span className="admin-sr-only">Filter articles by status</span>
            <select
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as "all" | ArticleStatus);
              }}
              value={status}
            >
              <option value="all">All statuses</option>
              <option value="draft">Drafts</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>

        {loadError && (
          <div className="admin-alert admin-alert--error" role="alert">
            <span>{loadError}</span>
            <button
              className="admin-content-retry"
              onClick={() => setRefresh((value) => value + 1)}
              type="button"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div aria-live="polite" className="admin-content-state">
            <LoaderCircle
              aria-hidden="true"
              className="admin-content-spinner"
            />
            Loading articles…
          </div>
        ) : articles.length === 0 && !loadError ? (
          <div className="admin-empty-state admin-content-empty">
            <BookOpenText aria-hidden="true" className="admin-articles__empty-icon" />
            <p className="admin-empty-state__title">No articles found</p>
            <p className="admin-empty-state__description">
              {search || status !== "all"
                ? "Try changing the search or status filter."
                : "Create your first article to get started."}
            </p>
          </div>
        ) : (
          <div className="admin-articles__list">
            {articles.map((article) => (
              <article className="admin-articles__card" key={article.id}>
                {article.coverImage ? (
                  <img
                    alt=""
                    className="admin-articles__cover"
                    src={mediaUrl(article.coverImage.url)}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="admin-articles__cover admin-articles__cover--empty"
                  >
                    <ImagePlus />
                  </div>
                )}
                <div className="admin-articles__copy">
                  <div className="admin-articles__title-row">
                    <h2>{article.title || "Untitled article"}</h2>
                    <span
                      className={`admin-articles__status admin-articles__status--${article.status}`}
                    >
                      {statusLabel(article.status)}
                    </span>
                  </div>
                  <p className="admin-articles__excerpt">
                    {article.excerpt || "No excerpt added yet."}
                  </p>
                  <div className="admin-articles__meta">
                    <span>{article.category || "Uncategorized"}</span>
                    {article.status === "published" && (
                      <span>Published {formatDate(article.publishedAt)}</span>
                    )}
                    <span>Updated {formatDate(article.updatedAt)}</span>
                  </div>
                </div>
                <div className="admin-articles__card-actions">
                  <button
                    aria-label={`Edit ${article.title}`}
                    className="admin-content-icon-button"
                    disabled={formLoading}
                    onClick={() => void openEditForm(article)}
                    type="button"
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    aria-label={`Delete ${article.title}`}
                    className="admin-content-icon-button admin-content-icon-button--danger"
                    disabled={deletingId === article.id}
                    onClick={() => void handleDelete(article)}
                    type="button"
                  >
                    {deletingId === article.id ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="admin-content-spinner"
                      />
                    ) : (
                      <Trash2 aria-hidden="true" />
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="admin-content-pagination">
            <span>
              Page {pagination.page} of {pagination.totalPages} ·{" "}
              {pagination.total} total
            </span>
            <div>
              <button
                className="admin-button admin-button--secondary"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                type="button"
              >
                <ArrowLeft aria-hidden="true" />
                Previous
              </button>
              <button
                className="admin-button admin-button--secondary"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                type="button"
              >
                Next
                <ArrowRight aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {formOpen && (
        <div
          className="admin-content-modal-backdrop admin-articles__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            aria-labelledby="admin-articles-form-title"
            aria-modal="true"
            className="admin-content-modal admin-articles__modal"
            role="dialog"
          >
            <div className="admin-content-modal__header">
              <div>
                <p className="admin-dashboard__eyebrow">
                  {editingArticle ? "Update content" : "New content"}
                </p>
                <h2 className="admin-panel__title" id="admin-articles-form-title">
                  {editingArticle ? "Edit article" : "Create article"}
                </h2>
              </div>
              <button
                aria-label="Close article form"
                className="admin-content-icon-button"
                disabled={saving}
                onClick={closeForm}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>

            {formLoading ? (
              <div aria-live="polite" className="admin-content-state">
                <LoaderCircle
                  aria-hidden="true"
                  className="admin-content-spinner"
                />
                Loading article…
              </div>
            ) : (
              <form
                className="admin-articles__form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleSave("update");
                }}
              >
                <div className="admin-articles__form-body">
                  <div className="admin-articles__form-grid">
                    <label className="admin-content-field admin-content-field--wide">
                      <span>Title <strong aria-hidden="true">*</strong></span>
                      <input
                        aria-invalid={Boolean(fieldErrors.title)}
                        aria-describedby={fieldErrors.title ? "article-title-error" : undefined}
                        autoFocus
                        maxLength={180}
                        onChange={(event) => updateField("title", event.target.value)}
                        placeholder="Write a clear article title"
                        required
                        value={form.title}
                      />
                      {fieldErrors.title && (
                        <small className="admin-articles__field-error" id="article-title-error">
                          {fieldErrors.title}
                        </small>
                      )}
                    </label>

                    <label className="admin-content-field admin-content-field--wide">
                      <span>Slug <strong aria-hidden="true">*</strong></span>
                      <input
                        aria-invalid={Boolean(fieldErrors.slug)}
                        aria-describedby={fieldErrors.slug ? "article-slug-error" : "article-slug-help"}
                        maxLength={180}
                        onChange={(event) => {
                          setSlugTouched(true);
                          updateField("slug", event.target.value.toLowerCase());
                        }}
                        pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                        placeholder="article-url-slug"
                        required
                        value={form.slug}
                      />
                      <small id={fieldErrors.slug ? "article-slug-error" : "article-slug-help"} className={fieldErrors.slug ? "admin-articles__field-error" : "admin-articles__hint"}>
                        {fieldErrors.slug ?? "Lowercase letters, numbers, and hyphens. Slugs must be unique."}
                      </small>
                    </label>

                    <label className="admin-content-field admin-content-field--wide">
                      <span>Excerpt</span>
                      <textarea
                        aria-invalid={Boolean(fieldErrors.excerpt)}
                        aria-describedby={fieldErrors.excerpt ? "article-excerpt-error" : undefined}
                        maxLength={500}
                        onChange={(event) => updateField("excerpt", event.target.value)}
                        placeholder="A short summary for the article listing"
                        rows={3}
                        value={form.excerpt}
                      />
                      {fieldErrors.excerpt && (
                        <small className="admin-articles__field-error" id="article-excerpt-error">
                          {fieldErrors.excerpt}
                        </small>
                      )}
                    </label>

                    <label className="admin-content-field admin-content-field--wide">
                      <span>Article content</span>
                      <textarea
                        aria-invalid={Boolean(fieldErrors.content)}
                        aria-describedby={fieldErrors.content ? "article-content-error" : "article-content-help"}
                        maxLength={100_000}
                        onChange={(event) => updateField("content", event.target.value)}
                        placeholder="Write your article body…"
                        rows={12}
                        value={form.content}
                      />
                      <small
                        className={fieldErrors.content ? "admin-articles__field-error" : "admin-articles__hint"}
                        id={fieldErrors.content ? "article-content-error" : "article-content-help"}
                      >
                        {fieldErrors.content ?? "Plain-text content. A rich-text editor is not installed."}
                      </small>
                    </label>

                    <label className="admin-content-field">
                      <span>Category</span>
                      <input
                        aria-invalid={Boolean(fieldErrors.category)}
                        aria-describedby={fieldErrors.category ? "article-category-error" : undefined}
                        maxLength={80}
                        onChange={(event) => updateField("category", event.target.value)}
                        placeholder="e.g. Design"
                        value={form.category}
                      />
                      {fieldErrors.category && (
                        <small className="admin-articles__field-error" id="article-category-error">
                          {fieldErrors.category}
                        </small>
                      )}
                    </label>

                    <label className="admin-content-field">
                      <span>Tags</span>
                      <input
                        aria-invalid={Boolean(fieldErrors.tags)}
                        aria-describedby={fieldErrors.tags ? "article-tags-error" : "article-tags-help"}
                        onChange={(event) => updateField("tags", event.target.value)}
                        placeholder="design, process, insights"
                        value={form.tags}
                      />
                      <small
                        className={fieldErrors.tags ? "admin-articles__field-error" : "admin-articles__hint"}
                        id={fieldErrors.tags ? "article-tags-error" : "article-tags-help"}
                      >
                        {fieldErrors.tags ?? "Separate tags with commas (up to 30)."}
                      </small>
                    </label>

                    <div className="admin-content-field admin-content-field--wide">
                      <span>Cover image</span>
                      {coverPreview && (
                        <img
                          alt="Article cover preview"
                          className="admin-articles__cover-preview"
                          src={coverPreview}
                        />
                      )}
                      <div className="admin-content-upload-row">
                        <input
                          accept="image/png,image/jpeg,image/webp"
                          aria-label="Choose article cover image"
                          onChange={handleCoverChange}
                          type="file"
                        />
                        {coverPreview && (
                          <button
                            className="admin-content-text-button"
                            onClick={clearCoverPreview}
                            type="button"
                          >
                            Remove image
                          </button>
                        )}
                      </div>
                    </div>

                    <label className="admin-content-field">
                      <span>SEO title</span>
                      <input
                        aria-invalid={Boolean(fieldErrors.seoTitle)}
                        aria-describedby={fieldErrors.seoTitle ? "article-seo-title-error" : undefined}
                        maxLength={180}
                        onChange={(event) => updateField("seoTitle", event.target.value)}
                        value={form.seoTitle}
                      />
                      {fieldErrors.seoTitle && (
                        <small className="admin-articles__field-error" id="article-seo-title-error">
                          {fieldErrors.seoTitle}
                        </small>
                      )}
                    </label>

                    <label className="admin-content-field">
                      <span>Display order</span>
                      <input
                        aria-invalid={Boolean(fieldErrors.displayOrder)}
                        aria-describedby={fieldErrors.displayOrder ? "article-order-error" : undefined}
                        min="0"
                        onChange={(event) => updateField("displayOrder", event.target.value)}
                        type="number"
                        value={form.displayOrder}
                      />
                      {fieldErrors.displayOrder && (
                        <small className="admin-articles__field-error" id="article-order-error">
                          {fieldErrors.displayOrder}
                        </small>
                      )}
                    </label>

                    <label className="admin-content-field admin-content-field--wide">
                      <span>SEO description</span>
                      <textarea
                        aria-invalid={Boolean(fieldErrors.seoDescription)}
                        aria-describedby={fieldErrors.seoDescription ? "article-seo-description-error" : undefined}
                        maxLength={320}
                        onChange={(event) => updateField("seoDescription", event.target.value)}
                        rows={3}
                        value={form.seoDescription}
                      />
                      {fieldErrors.seoDescription && (
                        <small className="admin-articles__field-error" id="article-seo-description-error">
                          {fieldErrors.seoDescription}
                        </small>
                      )}
                    </label>
                  </div>
                </div>

                {formError && (
                  <div className="admin-alert admin-alert--error" role="alert">
                    {formError}
                  </div>
                )}

                <div className="admin-articles__form-actions">
                  <button
                    className="admin-button admin-button--secondary"
                    disabled={saving}
                    onClick={closeForm}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="admin-button admin-button--secondary"
                    disabled={saving}
                    onClick={() => void handleSave("draft")}
                    type="button"
                  >
                    {saving ? <LoaderCircle className="admin-content-spinner" /> : null}
                    Save draft
                  </button>
                  {editingArticle && (
                    <button
                      className="admin-button admin-button--secondary"
                      disabled={saving}
                      onClick={() => void handleSave("update")}
                      type="button"
                    >
                      Update article
                    </button>
                  )}
                  <button
                    className="admin-button admin-button--primary"
                    disabled={saving}
                    onClick={() => void handleSave("publish")}
                    type="button"
                  >
                    {saving && <LoaderCircle className="admin-content-spinner" />}
                    {saving ? "Saving…" : "Publish"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}

export default function AdminArticlesPage() {
  return (
    <AdminRouteGuard>
      <ArticleManagementContent />
    </AdminRouteGuard>
  );
}
