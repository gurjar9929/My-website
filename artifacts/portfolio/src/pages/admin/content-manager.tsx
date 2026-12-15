import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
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
  deleteAdminContent,
  fetchAdminContent,
  saveAdminContent,
  uploadAdminImage,
  type AdminContentItem,
  type AdminContentType,
} from "@/lib/admin-content-api";

type FieldConfig = {
  name: string;
  label: string;
  kind?: "textarea" | "number" | "checkbox";
  required?: boolean;
  minLength?: number;
  min?: number;
  max?: number;
  placeholder?: string;
};

type FormValues = Record<string, string | boolean>;
type GalleryImage = {
  mediaId: string | null;
  url: string;
  file: File | null;
};

function validImageFile(file: File): boolean {
  return (
    ["image/png", "image/jpeg", "image/webp"].includes(file.type) &&
    file.size > 0 &&
    file.size <= 5 * 1024 * 1024
  );
}

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
const pageTitles: Record<AdminContentType, string> = {
  projects: "Projects",
  services: "Services",
  skills: "Skills",
  testimonials: "Testimonials",
};

const fields: Record<AdminContentType, FieldConfig[]> = {
  projects: [
    { name: "title", label: "Project title", required: true, minLength: 2 },
    { name: "slug", label: "Unique slug", required: true, placeholder: "my-project" },
    { name: "shortDescription", label: "Short description", kind: "textarea", required: true, minLength: 10 },
    { name: "description", label: "Description", kind: "textarea", required: true, minLength: 10 },
    { name: "category", label: "Category", required: true },
    { name: "technologies", label: "Technologies (one per line)", kind: "textarea" },
    { name: "liveUrl", label: "Live project URL", placeholder: "https://example.com" },
    { name: "sourceUrl", label: "Source URL", placeholder: "https://example.com/repository" },
    { name: "sortOrder", label: "Sort order", kind: "number", required: true },
    { name: "featured", label: "Featured project", kind: "checkbox" },
    { name: "isPublished", label: "Published", kind: "checkbox" },
  ],
  services: [
    { name: "title", label: "Service title", required: true, minLength: 2 },
    { name: "slug", label: "Unique slug", required: true, placeholder: "web-design" },
    { name: "description", label: "Description", kind: "textarea", required: true, minLength: 10 },
    { name: "features", label: "Features (one per line)", kind: "textarea" },
    { name: "icon", label: "Icon name", placeholder: "PenTool" },
    { name: "pricingLabel", label: "Pricing label" },
    { name: "sortOrder", label: "Sort order", kind: "number", required: true },
    { name: "isActive", label: "Active", kind: "checkbox" },
  ],
  skills: [
    { name: "name", label: "Skill name", required: true },
    { name: "category", label: "Category", required: true },
    { name: "level", label: "Proficiency (0–100)", kind: "number", required: true },
    { name: "icon", label: "Icon name" },
    { name: "sortOrder", label: "Sort order", kind: "number", required: true },
    { name: "isActive", label: "Active", kind: "checkbox" },
  ],
  testimonials: [
    { name: "clientName", label: "Client name", required: true, minLength: 2 },
    { name: "designation", label: "Designation" },
    { name: "company", label: "Company" },
    { name: "reviewContent", label: "Testimonial", kind: "textarea", required: true, minLength: 10 },
    { name: "rating", label: "Rating (1–5)", kind: "number", required: true, min: 1, max: 5 },
    { name: "sortOrder", label: "Display order", kind: "number", required: true },
    { name: "isVisible", label: "Active", kind: "checkbox" },
  ],
};

function emptyForm(type: AdminContentType): FormValues {
  if (type === "projects") {
    return {
      title: "",
      slug: "",
      shortDescription: "",
      description: "",
      category: "",
      technologies: "",
      thumbnailMediaId: "",
      liveUrl: "",
      sourceUrl: "",
      sortOrder: "0",
      featured: false,
      isPublished: false,
    };
  }
  if (type === "services") {
    return {
      title: "",
      slug: "",
      description: "",
      features: "",
      icon: "",
      pricingLabel: "",
      sortOrder: "0",
      isActive: true,
    };
  }
  if (type === "skills") {
    return {
      name: "",
      category: "",
      level: "0",
      icon: "",
      imageMediaId: "",
      sortOrder: "0",
      isActive: true,
    };
  }
  return {
    clientName: "",
    designation: "",
    company: "",
    reviewContent: "",
    rating: "",
    imageMediaId: "",
    sortOrder: "0",
    isVisible: true,
  };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumberString(value: unknown, fallback = 0): string {
  return typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : String(fallback);
}

function mediaUrl(value: string): string {
  if (!value.startsWith("/") || !apiBaseUrl) return value;
  return `${apiBaseUrl.replace(/\/+$/, "")}${value}`;
}

function getNestedImage(item: AdminContentItem, key: string): string {
  const image = item[key];
  if (
    typeof image === "object" &&
    image !== null &&
    "url" in image &&
    typeof image.url === "string"
  ) {
    return mediaUrl(image.url);
  }
  return "";
}

function getGallery(item: AdminContentItem | null): GalleryImage[] {
  if (!item || !Array.isArray(item.gallery)) return [];
  return item.gallery.flatMap((image) => {
    if (
      typeof image === "object" &&
      image !== null &&
      "id" in image &&
      typeof image.id === "string" &&
      "url" in image &&
      typeof image.url === "string"
    ) {
      return [{ mediaId: image.id, url: mediaUrl(image.url), file: null }];
    }
    return [];
  });
}

function valuesFromItem(
  type: AdminContentType,
  item: AdminContentItem | null,
): FormValues {
  if (!item) return emptyForm(type);
  const form = emptyForm(type);
  for (const [key, defaultValue] of Object.entries(form)) {
    const value = item[key];
    if (typeof defaultValue === "boolean") {
      form[key] = asBoolean(value, defaultValue);
    } else if (key === "sortOrder" || key === "level" || key === "rating") {
      form[key] = asNumberString(value);
    } else if (key === "technologies" || key === "features") {
      form[key] = Array.isArray(value)
        ? value.filter((entry): entry is string => typeof entry === "string").join("\n")
        : "";
    } else {
      form[key] = asString(value);
    }
  }
  return form;
}

function textList(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function payloadFromForm(
  type: AdminContentType,
  form: FormValues,
  mediaIds: { thumbnailId?: string | null; imageId?: string | null; galleryIds?: string[] },
): Record<string, unknown> {
  const value = (key: string) => form[key];
  const number = (key: string) => Number(value(key) || 0);
  const nullableText = (key: string) => {
    const result = String(value(key) ?? "").trim();
    return result || null;
  };

  if (type === "projects") {
    return {
      title: value("title"),
      slug: value("slug"),
      shortDescription: value("shortDescription"),
      description: value("description"),
      category: value("category"),
      technologies: textList(String(value("technologies") ?? "")),
      thumbnailMediaId: mediaIds.thumbnailId ?? null,
      galleryMediaIds: mediaIds.galleryIds ?? [],
      liveUrl: nullableText("liveUrl"),
      sourceUrl: nullableText("sourceUrl"),
      featured: value("featured"),
      isPublished: value("isPublished"),
      sortOrder: number("sortOrder"),
    };
  }
  if (type === "services") {
    return {
      title: value("title"),
      slug: value("slug"),
      description: value("description"),
      features: textList(String(value("features") ?? "")),
      icon: nullableText("icon"),
      pricingLabel: nullableText("pricingLabel"),
      isActive: value("isActive"),
      sortOrder: number("sortOrder"),
    };
  }
  if (type === "testimonials") {
    return {
      clientName: value("clientName"),
      designation: nullableText("designation"),
      company: nullableText("company"),
      reviewContent: value("reviewContent"),
      rating: number("rating"),
      imageMediaId: mediaIds.imageId ?? null,
      isVisible: value("isVisible"),
      sortOrder: number("sortOrder"),
    };
  }
  return {
    name: value("name"),
    category: value("category"),
    level: number("level"),
    icon: nullableText("icon"),
    imageMediaId: mediaIds.imageId ?? null,
    isActive: value("isActive"),
    sortOrder: number("sortOrder"),
  };
}

function itemTitle(type: AdminContentType, item: AdminContentItem): string {
  const key =
    type === "skills"
      ? "name"
      : type === "testimonials"
        ? "clientName"
        : "title";
  return asString(item[key]) || "Untitled";
}

function itemSummary(type: AdminContentType, item: AdminContentItem): string {
  if (type === "projects") {
    return asString(item.shortDescription) || asString(item.category);
  }
  if (type === "services") return asString(item.description);
  if (type === "testimonials") return asString(item.reviewContent);
  return asString(item.category);
}

function itemIsActive(type: AdminContentType, item: AdminContentItem): boolean {
  if (type === "projects") return asBoolean(item.isPublished);
  return asBoolean(item[type === "testimonials" ? "isVisible" : "isActive"]);
}

function formatContentDate(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function AdminContentManagerContent({
  type,
}: {
  type: AdminContentType;
}) {
  const { state } = useAdminAuth();
  const [items, setItems] = useState<AdminContentItem[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminContentItem | null>(null);
  const [form, setForm] = useState<FormValues>(() => emptyForm(type));
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [contentImageFile, setContentImageFile] = useState<File | null>(null);
  const [contentImagePreview, setContentImagePreview] = useState("");
  const [gallery, setGallery] = useState<GalleryImage[]>([]);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchAdminContent(
        type,
        { page, search, status, category },
        apiBaseUrl,
      );
      setItems(result.items);
      setPagination(result.pagination);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load portfolio content.",
      );
    } finally {
      setLoading(false);
    }
  }, [category, page, refresh, search, status, type]);

  useEffect(() => {
    if (state.status === "authenticated") void loadContent();
  }, [loadContent, state.status]);

  const filters = useMemo(() => {
    const options =
      type === "projects"
        ? [
            ["all", "All projects"],
            ["published", "Published"],
            ["draft", "Drafts"],
          ]
        : [
            ["all", `All ${type}`],
            ["active", "Active"],
            ["inactive", "Inactive"],
          ];
    return options;
  }, [type]);

  function openCreateForm() {
    setEditingItem(null);
    setForm(emptyForm(type));
    setThumbnailFile(null);
    setThumbnailPreview("");
    setContentImageFile(null);
    setContentImagePreview("");
    setGallery([]);
    setFormError("");
    setFormOpen(true);
  }

  function openEditForm(item: AdminContentItem) {
    setEditingItem(item);
    setForm(valuesFromItem(type, item));
    setThumbnailFile(null);
    setThumbnailPreview(getNestedImage(item, "thumbnail"));
    setContentImageFile(null);
    setContentImagePreview(getNestedImage(item, "image"));
    setGallery(getGallery(item));
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingItem(null);
    setThumbnailFile(null);
    setContentImageFile(null);
    setGallery([]);
  }

  function setValue(name: string, value: string | boolean) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function handleThumbnailChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!validImageFile(file)) {
      setFormError("Choose a PNG, JPEG or WebP image up to 5 MB.");
      event.currentTarget.value = "";
      return;
    }
    setFormError("");
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
    event.currentTarget.value = "";
  }

  function handleContentImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!validImageFile(file)) {
      setFormError("Choose a PNG, JPEG or WebP image up to 5 MB.");
      event.currentTarget.value = "";
      return;
    }
    setFormError("");
    setContentImageFile(file);
    setContentImagePreview(URL.createObjectURL(file));
    event.currentTarget.value = "";
  }

  function handleGalleryChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    if (files.some((file) => !validImageFile(file))) {
      setFormError("Choose PNG, JPEG or WebP gallery images up to 5 MB each.");
      event.currentTarget.value = "";
      return;
    }
    if (gallery.length + files.length > 12) {
      setFormError("A project gallery can contain at most 12 images.");
      event.currentTarget.value = "";
      return;
    }
    setFormError("");
    setGallery((current) => [
      ...current,
      ...files.map((file) => ({
        mediaId: null,
        url: URL.createObjectURL(file),
        file,
      })),
    ]);
    event.currentTarget.value = "";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const mediaIds: {
        thumbnailId?: string | null;
        imageId?: string | null;
        galleryIds?: string[];
      } = {};
      if (type === "projects") {
        mediaIds.thumbnailId = asString(form.thumbnailMediaId) || null;
        if (thumbnailFile) {
          const uploaded = await uploadAdminImage(
            thumbnailFile,
            asString(form.title),
            apiBaseUrl,
          );
          mediaIds.thumbnailId = uploaded.id;
        }
        mediaIds.galleryIds = await Promise.all(
          gallery.map(async (image) => {
            if (image.mediaId) return image.mediaId;
            if (!image.file) return "";
            const uploaded = await uploadAdminImage(
              image.file,
              asString(form.title),
              apiBaseUrl,
            );
            return uploaded.id;
          }),
        ).then((ids) => ids.filter(Boolean));
      } else if (type === "skills" || type === "testimonials") {
        mediaIds.imageId = asString(form.imageMediaId) || null;
        if (contentImageFile) {
          const uploaded = await uploadAdminImage(
            contentImageFile,
            asString(form[type === "testimonials" ? "clientName" : "name"]),
            apiBaseUrl,
          );
          mediaIds.imageId = uploaded.id;
        }
      }

      await saveAdminContent(
        type,
        editingItem?.id ?? null,
        payloadFromForm(type, form, mediaIds),
        apiBaseUrl,
      );
      closeForm();
      setRefresh((value) => value + 1);
    } catch (saveError) {
      setFormError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save this content.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: AdminContentItem) {
    if (!window.confirm(`Delete "${itemTitle(type, item)}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(item.id);
    setError("");
    try {
      await deleteAdminContent(type, item.id, apiBaseUrl);
      setRefresh((value) => value + 1);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete this content.",
      );
    } finally {
      setDeletingId("");
    }
  }

  if (state.status !== "authenticated") return null;

  return (
    <AdminLayout user={state.user}>
      <div className="admin-content-page__heading">
        <div>
          <p className="admin-dashboard__eyebrow">Portfolio content</p>
          <h1 className="admin-dashboard__title">{pageTitles[type]}</h1>
          <p className="admin-dashboard__description">
            Create, update, publish, and organize {type} shown on your portfolio.
          </p>
        </div>
        <button
          className="admin-button admin-button--primary"
          onClick={openCreateForm}
          type="button"
        >
          <Plus aria-hidden="true" />
          Add {
            type === "projects"
              ? "project"
              : type === "services"
                ? "service"
                : type === "skills"
                  ? "skill"
                  : "testimonial"
          }
        </button>
      </div>

      <section className="admin-panel admin-content-panel">
        <div className="admin-content-toolbar">
          <label className="admin-content-search">
            <Search aria-hidden="true" />
            <span className="admin-sr-only">Search {type}</span>
            <input
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder={`Search ${type}…`}
              type="search"
              value={search}
            />
          </label>
          {(type === "projects" || type === "skills") && (
            <label className="admin-content-filter">
              <span className="admin-sr-only">Filter by category</span>
              <input
                onChange={(event) => {
                  setPage(1);
                  setCategory(event.target.value);
                }}
                placeholder="Filter by category"
                value={category}
              />
            </label>
          )}
          <label className="admin-content-filter">
            <span className="admin-sr-only">Filter by status</span>
            <select
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
              value={status}
            >
              {filters.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <div className="admin-alert admin-alert--error" role="alert">
            {error}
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
            <LoaderCircle aria-hidden="true" className="admin-content-spinner" />
            Loading {type}…
          </div>
        ) : items.length === 0 && !error ? (
          <div className="admin-empty-state admin-content-empty">
            <p className="admin-empty-state__title">No {type} found</p>
            <p className="admin-empty-state__description">
              {search || category || status !== "all"
                ? "Try changing the search or filters."
                : `Create your first ${
                    type === "projects"
                      ? "project"
                      : type === "services"
                        ? "service"
                        : type === "skills"
                          ? "skill"
                          : "testimonial"
                  } to get started.`}
            </p>
          </div>
        ) : (
          <div className="admin-content-list">
            {items.map((item) => {
              const image =
                type === "projects"
                  ? getNestedImage(item, "thumbnail")
                  : type === "skills" || type === "testimonials"
                    ? getNestedImage(item, "image")
                    : "";
              return (
                <article className="admin-content-card" key={item.id}>
                  {image ? (
                    <img alt="" className="admin-content-card__image" src={image} />
                  ) : (
                    <div aria-hidden="true" className="admin-content-card__image-placeholder">
                      <ImagePlus />
                    </div>
                  )}
                  <div className="admin-content-card__copy">
                    <div className="admin-content-card__title-row">
                      <h2>{itemTitle(type, item)}</h2>
                      <span
                        className={`admin-content-status ${
                          itemIsActive(type, item)
                            ? "admin-content-status--active"
                            : "admin-content-status--inactive"
                        }`}
                      >
                        {type === "projects"
                          ? itemIsActive(type, item) ? "Published" : "Draft"
                          : itemIsActive(type, item) ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="admin-content-card__summary">
                      {itemSummary(type, item)}
                    </p>
                    <p className="admin-content-card__meta">
                      {type === "projects"
                        ? asString(item.category)
                        : type === "skills"
                          ? `${asString(item.category)} · ${asNumberString(item.level)}%`
                          : type === "testimonials"
                            ? [asString(item.designation), asString(item.company)].filter(Boolean).join(" · ")
                            : asString(item.slug)}
                      {" · "}
                      Created {formatContentDate(item.createdAt) || "—"}
                      {" · "}
                      Updated {formatContentDate(item.updatedAt) || "—"}
                    </p>
                  </div>
                  <div className="admin-content-card__actions">
                    <button
                      aria-label={`Edit ${itemTitle(type, item)}`}
                      className="admin-content-icon-button"
                      onClick={() => openEditForm(item)}
                      type="button"
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      aria-label={`Delete ${itemTitle(type, item)}`}
                      className="admin-content-icon-button admin-content-icon-button--danger"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item)}
                      type="button"
                    >
                      {deletingId === item.id ? (
                        <LoaderCircle aria-hidden="true" className="admin-content-spinner" />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="admin-content-pagination">
            <span>
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
            </span>
            <div>
              <button
                className="admin-button admin-button--secondary"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                type="button"
              >
                <ArrowLeft aria-hidden="true" />
                Previous
              </button>
              <button
                className="admin-button admin-button--secondary"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => setPage((value) => value + 1)}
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
        <div className="admin-content-modal-backdrop">
          <section
            aria-labelledby="admin-content-form-title"
            aria-modal="true"
            className={`admin-content-modal${
              type === "testimonials" && !editingItem
                ? " admin-content-modal--testimonial"
                : ""
            }`}
            role="dialog"
          >
            <div className="admin-content-modal__header">
              <div>
                <p className="admin-dashboard__eyebrow">
                  {editingItem ? "Update content" : "New content"}
                </p>
                <h2 className="admin-panel__title" id="admin-content-form-title">
                  {editingItem ? "Edit" : "Create"} {
                    type === "projects"
                      ? "project"
                      : type === "services"
                        ? "service"
                        : type === "skills"
                          ? "skill"
                          : "testimonial"
                  }
                </h2>
              </div>
              <button
                aria-label="Close form"
                className="admin-content-icon-button"
                onClick={closeForm}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <form className="admin-content-form" onSubmit={(event) => void handleSubmit(event)}>
              <div className="admin-content-form__grid">
                {fields[type].map((field) => (
                  <label
                    className={`admin-content-field ${
                      field.kind === "textarea" || field.kind === "checkbox"
                        ? "admin-content-field--wide"
                        : ""
                    }`}
                    key={field.name}
                  >
                    {field.kind === "checkbox" ? (
                      <span className="admin-content-checkbox">
                        <input
                          checked={asBoolean(form[field.name])}
                          onChange={(event) => setValue(field.name, event.target.checked)}
                          type="checkbox"
                        />
                        {field.label}
                      </span>
                    ) : (
                      <>
                        <span>{field.label}</span>
                        {field.kind === "textarea" ? (
                          <textarea
                            minLength={field.minLength}
                            onChange={(event) => setValue(field.name, event.target.value)}
                            required={field.required}
                            rows={field.name === "description" ? 5 : 3}
                            value={String(form[field.name] ?? "")}
                          />
                        ) : (
                          <input
                            min={field.kind === "number" ? field.min ?? 0 : undefined}
                            max={field.kind === "number" ? field.max : undefined}
                            minLength={field.minLength}
                            onChange={(event) => setValue(field.name, event.target.value)}
                            pattern={field.name === "slug" ? "[a-z0-9]+(?:-[a-z0-9]+)*" : undefined}
                            placeholder={field.placeholder}
                            required={field.required}
                            type={field.kind === "number" ? "number" : "text"}
                            value={String(form[field.name] ?? "")}
                          />
                        )}
                      </>
                    )}
                  </label>
                ))}

                {type === "projects" && (
                  <>
                    <div className="admin-content-field admin-content-field--wide">
                      <span>Thumbnail image</span>
                      {thumbnailPreview && (
                        <img
                          alt="Thumbnail preview"
                          className="admin-content-preview"
                          src={thumbnailPreview}
                        />
                      )}
                      <div className="admin-content-upload-row">
                        <input
                          accept="image/png,image/jpeg,image/webp"
                          aria-label="Choose project thumbnail"
                          onChange={handleThumbnailChange}
                          type="file"
                        />
                        {thumbnailPreview && (
                          <button
                            className="admin-content-text-button"
                            onClick={() => {
                              setThumbnailFile(null);
                              setThumbnailPreview("");
                              setValue("thumbnailMediaId", "");
                            }}
                            type="button"
                          >
                            Remove image
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="admin-content-field admin-content-field--wide">
                      <span>Project gallery (up to 12 images)</span>
                      <div className="admin-content-gallery">
                        {gallery.map((image, index) => (
                          <div className="admin-content-gallery__item" key={image.mediaId ?? image.url}>
                            <img alt={`Gallery preview ${index + 1}`} src={image.url} />
                            <button
                              aria-label={`Remove gallery image ${index + 1}`}
                              className="admin-content-gallery__remove"
                              onClick={() => {
                                setGallery((current) => current.filter((_, itemIndex) => itemIndex !== index));
                              }}
                              type="button"
                            >
                              <X aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        {gallery.length < 12 && (
                          <label className="admin-content-gallery__add">
                            <ImagePlus aria-hidden="true" />
                            <span>Add images</span>
                            <input
                              accept="image/png,image/jpeg,image/webp"
                              aria-label="Add project gallery images"
                              multiple
                              onChange={handleGalleryChange}
                              type="file"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {(type === "skills" || type === "testimonials") && (
                  <div className="admin-content-field admin-content-field--wide">
                    <span>{type === "testimonials" ? "Client profile image" : "Skill image"}</span>
                    {contentImagePreview && (
                      <img
                        alt={type === "testimonials" ? "Client profile image preview" : "Skill image preview"}
                        className="admin-content-preview"
                        src={contentImagePreview}
                      />
                    )}
                    <div className="admin-content-upload-row">
                      <input
                        accept="image/png,image/jpeg,image/webp"
                        aria-label={type === "testimonials" ? "Choose client profile image" : "Choose skill image"}
                        onChange={handleContentImageChange}
                        type="file"
                      />
                      {contentImagePreview && (
                        <button
                          className="admin-content-text-button"
                          onClick={() => {
                            setContentImageFile(null);
                            setContentImagePreview("");
                            setValue("imageMediaId", "");
                          }}
                          type="button"
                        >
                          Remove image
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {formError && (
                <div className="admin-alert admin-alert--error" role="alert">
                  {formError}
                </div>
              )}
              <div className="admin-content-form__actions">
                <button
                  className="admin-button admin-button--secondary"
                  onClick={closeForm}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="admin-button admin-button--primary"
                  disabled={saving}
                  type="submit"
                >
                  {saving && <LoaderCircle aria-hidden="true" className="admin-content-spinner" />}
                  {saving ? "Saving…" : editingItem ? "Save changes" : "Create"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}

export default function AdminContentManagerPage({
  type,
}: {
  type: AdminContentType;
}) {
  return (
    <AdminRouteGuard>
      <AdminContentManagerContent type={type} />
    </AdminRouteGuard>
  );
}
