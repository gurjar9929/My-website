import { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Building2,
  Inbox,
  LoaderCircle,
  Mail,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { AdminRouteGuard } from "@/components/admin/admin-route-guard";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import {
  archiveAdminInquiry,
  deleteAdminInquiry,
  fetchAdminInquiries,
  fetchAdminInquiry,
  fetchAdminInquiryStats,
  inquiryStatuses,
  restoreAdminInquiry,
  updateAdminInquiryStatus,
  type AdminInquiry,
  type AdminInquiryStats,
  type InquiryManagedStatus,
  type InquiryStatus,
} from "@/lib/admin-inquiries-api";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
const pageSize = 10;

const statusLabels: Record<InquiryManagedStatus, string> = {
  new: "New",
  read: "Read",
  replied: "Replied",
  archived: "Archived",
};

const statusOptions: Array<{ value: InquiryStatus; label: string }> = [
  { value: "all", label: "All inquiries" },
  { value: "new", label: "New" },
  { value: "read", label: "Read" },
  { value: "replied", label: "Replied" },
  { value: "archived", label: "Archived" },
];

const metricCards: Array<{
  key: "total" | "new" | "replied" | "archived";
  label: string;
  status: InquiryStatus;
}> = [
  { key: "total", label: "Total inquiries", status: "all" },
  { key: "new", label: "New", status: "new" },
  { key: "replied", label: "Replied", status: "replied" },
  { key: "archived", label: "Archived", status: "archived" },
];

function isInquiryStatus(value: string): value is InquiryStatus {
  return inquiryStatuses.some((status) => status === value);
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function statusClass(status: InquiryManagedStatus): string {
  return `admin-inquiry-status admin-inquiry-status--${status}`;
}

function AdminInquiriesContent() {
  const { state } = useAdminAuth();
  const [items, setItems] = useState<AdminInquiry[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize,
    total: 0,
    totalPages: 0,
  });
  const [stats, setStats] = useState<AdminInquiryStats | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InquiryStatus>("all");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [selected, setSelected] = useState<AdminInquiry | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<
    "" | "status" | "archive" | "restore" | "delete"
  >("");
  const detailRequest = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch !== search) {
        setSearch(nextSearch);
        setPage(1);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    let active = true;
    setLoading(true);
    setError("");

    void fetchAdminInquiries({ page, search, status }, apiBaseUrl)
      .then((result) => {
        if (!active) return;
        if (page > 1 && page > result.pagination.totalPages) {
          setPage(Math.max(1, result.pagination.totalPages));
          return;
        }
        setItems(result.items);
        setPagination(result.pagination);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setItems([]);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load contact inquiries.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, refresh, search, state.status, status]);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    let active = true;
    setStatsLoading(true);
    setStatsError("");

    void fetchAdminInquiryStats(apiBaseUrl)
      .then((result) => {
        if (active) setStats(result);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setStatsError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load inquiry statistics.",
        );
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refresh, state.status]);

  const closeDetails = useCallback(() => {
    detailRequest.current += 1;
    setSelectedId("");
    setSelected(null);
    setDetailError("");
    setActionError("");
    setConfirmingDelete(false);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyAction) closeDetails();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busyAction, closeDetails, selectedId]);

  async function openDetails(item: AdminInquiry) {
    const requestId = ++detailRequest.current;
    setSelectedId(item.id);
    setSelected(item);
    setDetailLoading(true);
    setDetailError("");
    setActionError("");
    setConfirmingDelete(false);
    try {
      const result = await fetchAdminInquiry(item.id, apiBaseUrl);
      if (detailRequest.current === requestId) setSelected(result);
    } catch (loadError) {
      if (detailRequest.current === requestId) {
        setDetailError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load the complete inquiry.",
        );
      }
    } finally {
      if (detailRequest.current === requestId) setDetailLoading(false);
    }
  }

  async function changeStatus(nextStatus: InquiryManagedStatus) {
    if (!selected || nextStatus === "archived") return;
    setBusyAction("status");
    setActionError("");
    try {
      const updated = await updateAdminInquiryStatus(
        selected.id,
        nextStatus,
        apiBaseUrl,
      );
      setSelected(updated);
      setRefresh((value) => value + 1);
    } catch (updateError) {
      setActionError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update the inquiry status.",
      );
    } finally {
      setBusyAction("");
    }
  }

  async function changeArchiveState(action: "archive" | "restore") {
    if (!selected) return;
    setBusyAction(action);
    setActionError("");
    try {
      const updated =
        action === "archive"
          ? await archiveAdminInquiry(selected.id, apiBaseUrl)
          : await restoreAdminInquiry(selected.id, apiBaseUrl);
      setSelected(updated);
      setRefresh((value) => value + 1);
    } catch (updateError) {
      setActionError(
        updateError instanceof Error
          ? updateError.message
          : `Unable to ${action} this inquiry.`,
      );
    } finally {
      setBusyAction("");
    }
  }

  async function confirmDelete() {
    if (!selected) return;
    setBusyAction("delete");
    setActionError("");
    try {
      await deleteAdminInquiry(selected.id, apiBaseUrl);
      closeDetails();
      setRefresh((value) => value + 1);
    } catch (deleteError) {
      setActionError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete this inquiry.",
      );
    } finally {
      setBusyAction("");
    }
  }

  if (state.status !== "authenticated") return null;

  return (
    <AdminLayout user={state.user}>
      <div className="admin-content-page__heading">
        <div>
          <p className="admin-dashboard__eyebrow">Messages from your website</p>
          <h1 className="admin-dashboard__title">Contact inquiries</h1>
          <p className="admin-dashboard__description">
            Review incoming project requests, track replies, and archive resolved inquiries.
          </p>
        </div>
      </div>

      <section aria-label="Inquiry statistics" className="admin-inquiry-stats-grid">
        {metricCards.map(({ key, label, status: filter }) => (
          <button
            aria-pressed={status === filter}
            className={`admin-inquiry-stat ${
              status === filter ? "admin-inquiry-stat--selected" : ""
            }`}
            key={key}
            onClick={() => {
              setPage(1);
              setStatus(filter);
            }}
            type="button"
          >
            <span className="admin-inquiry-stat__label">{label}</span>
            <span className="admin-inquiry-stat__value">
              {stats ? stats[key] : statsLoading ? "…" : "—"}
            </span>
          </button>
        ))}
      </section>

      {statsError && (
        <div className="admin-alert admin-alert--error" role="alert">
          {statsError}
          <button
            className="admin-content-retry"
            onClick={() => setRefresh((value) => value + 1)}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      <section
        aria-label="Contact inquiry list"
        className="admin-panel admin-content-panel admin-inquiries-panel"
      >
        <div className="admin-content-toolbar">
          <label className="admin-content-search">
            <Search aria-hidden="true" />
            <span className="admin-sr-only">Search inquiries</span>
            <input
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email, service or message…"
              type="search"
              value={searchInput}
            />
          </label>
          <label className="admin-content-filter admin-inquiry-filter">
            <span className="admin-sr-only">Filter inquiries by status</span>
            <select
              onChange={(event) => {
                if (isInquiryStatus(event.target.value)) {
                  setPage(1);
                  setStatus(event.target.value);
                }
              }}
              value={status}
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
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
            Loading inquiries…
          </div>
        ) : items.length === 0 && !error ? (
          <div className="admin-empty-state admin-content-empty">
            <p className="admin-empty-state__title">No inquiries found</p>
            <p className="admin-empty-state__description">
              {search || status !== "all"
                ? "Try changing the search or status filter."
                : "New submissions from the public contact form will appear here."}
            </p>
          </div>
        ) : (
          <div className="admin-inquiry-list">
            {items.map((item) => (
              <article className="admin-inquiry-card" key={item.id}>
                <div className="admin-inquiry-card__heading">
                  <div className="admin-inquiry-card__identity">
                    <h2>{item.fullName}</h2>
                    <span className={statusClass(item.status)}>
                      {statusLabels[item.status]}
                    </span>
                  </div>
                  <time dateTime={item.createdAt}>
                    {formatDate(item.createdAt)}
                  </time>
                </div>
                <div className="admin-inquiry-card__meta">
                  <span>{item.email}</span>
                  <span>{item.service}</span>
                </div>
                <p className="admin-inquiry-card__message">{item.message}</p>
                <div className="admin-inquiry-card__actions">
                  <button
                    className="admin-button admin-button--secondary"
                    onClick={() => void openDetails(item)}
                    type="button"
                  >
                    View details
                  </button>
                </div>
              </article>
            ))}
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

      {selected && selectedId && (
        <div
          className="admin-content-modal-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !busyAction
            ) {
              closeDetails();
            }
          }}
        >
          <section
            aria-labelledby="admin-inquiry-detail-title"
            aria-modal="true"
            className="admin-content-modal admin-inquiry-detail"
            role="dialog"
          >
            <div className="admin-content-modal__header">
              <div>
                <p className="admin-dashboard__eyebrow">Contact message</p>
                <h2
                  className="admin-panel__title"
                  id="admin-inquiry-detail-title"
                >
                  {selected.fullName}
                </h2>
              </div>
              <button
                aria-label="Close inquiry details"
                className="admin-content-icon-button"
                disabled={Boolean(busyAction)}
                onClick={closeDetails}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>

            {detailLoading && (
              <div aria-live="polite" className="admin-content-state">
                <LoaderCircle
                  aria-hidden="true"
                  className="admin-content-spinner"
                />
                Loading full details…
              </div>
            )}
            {detailError && (
              <div className="admin-alert admin-alert--error" role="alert">
                {detailError}
                <button
                  className="admin-content-retry"
                  onClick={() => void openDetails(selected)}
                  type="button"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="admin-inquiry-detail__status-row">
              <span className={statusClass(selected.status)}>
                {statusLabels[selected.status]}
              </span>
              <label className="admin-content-filter admin-inquiry-detail__status-control">
                <span className="admin-sr-only">Update inquiry status</span>
                <select
                  disabled={
                    selected.status === "archived" || busyAction !== ""
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "new" || value === "read" || value === "replied") {
                      void changeStatus(value);
                    }
                  }}
                  value={
                    selected.status === "archived" ? "archived" : selected.status
                  }
                >
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                  <option disabled value="archived">Archived</option>
                </select>
              </label>
            </div>

            <div className="admin-inquiry-detail__facts">
              <div>
                <Mail aria-hidden="true" />
                <span>Email</span>
                <a href={`mailto:${selected.email}`}>{selected.email}</a>
              </div>
              <div>
                <Phone aria-hidden="true" />
                <span>Phone</span>
                <a href={`tel:${selected.phone.replace(/[^\d+]/g, "")}`}>
                  {selected.phone}
                </a>
              </div>
              <div>
                <Building2 aria-hidden="true" />
                <span>Company</span>
                <strong>{selected.company || "Not provided"}</strong>
              </div>
              <div>
                <Inbox aria-hidden="true" />
                <span>Service</span>
                <strong>{selected.service}</strong>
              </div>
              <div>
                <span className="admin-inquiry-detail__fact-icon" />
                <span>Received</span>
                <strong>{formatDate(selected.createdAt)}</strong>
              </div>
              <div>
                <span className="admin-inquiry-detail__fact-icon" />
                <span>Follow-up</span>
                <strong>{selected.followUpStatus}</strong>
              </div>
              {selected.repliedAt && (
                <div>
                  <span className="admin-inquiry-detail__fact-icon" />
                  <span>Marked replied</span>
                  <strong>{formatDate(selected.repliedAt)}</strong>
                </div>
              )}
            </div>

            <section className="admin-inquiry-detail__message">
              <h3>Message</h3>
              <p>{selected.message}</p>
            </section>

            {actionError && (
              <div className="admin-alert admin-alert--error" role="alert">
                {actionError}
              </div>
            )}

            {confirmingDelete ? (
              <div
                aria-labelledby="admin-inquiry-delete-title"
                aria-modal="true"
                className="admin-inquiry-confirm"
                role="alertdialog"
              >
                <h3 id="admin-inquiry-delete-title">Delete this inquiry?</h3>
                <p>
                  This permanently removes the inquiry record and cannot be undone.
                </p>
                <div>
                  <button
                    className="admin-button admin-button--secondary"
                    disabled={busyAction === "delete"}
                    onClick={() => setConfirmingDelete(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="admin-button admin-button--danger"
                    disabled={busyAction === "delete"}
                    onClick={() => void confirmDelete()}
                    type="button"
                  >
                    {busyAction === "delete" ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="admin-content-spinner"
                      />
                    ) : (
                      <Trash2 aria-hidden="true" />
                    )}
                    Delete inquiry
                  </button>
                </div>
              </div>
            ) : (
              <div className="admin-inquiry-detail__actions">
                <a
                  className="admin-button admin-button--primary"
                  href={`mailto:${selected.email}?subject=${encodeURIComponent(
                    `Re: ${selected.service} inquiry`,
                  )}`}
                >
                  <Mail aria-hidden="true" />
                  Reply by email
                </a>
                {selected.status === "archived" ? (
                  <button
                    className="admin-button admin-button--secondary"
                    disabled={busyAction !== ""}
                    onClick={() => void changeArchiveState("restore")}
                    type="button"
                  >
                    {busyAction === "restore" ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="admin-content-spinner"
                      />
                    ) : (
                      <RotateCcw aria-hidden="true" />
                    )}
                    Restore
                  </button>
                ) : (
                  <button
                    className="admin-button admin-button--secondary"
                    disabled={busyAction !== ""}
                    onClick={() => void changeArchiveState("archive")}
                    type="button"
                  >
                    {busyAction === "archive" ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="admin-content-spinner"
                      />
                    ) : (
                      <Archive aria-hidden="true" />
                    )}
                    Archive
                  </button>
                )}
                <button
                  aria-label="Delete inquiry"
                  className="admin-content-icon-button admin-content-icon-button--danger"
                  disabled={busyAction !== ""}
                  onClick={() => setConfirmingDelete(true)}
                  type="button"
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}

export default function AdminInquiriesPage() {
  return (
    <AdminRouteGuard>
      <AdminInquiriesContent />
    </AdminRouteGuard>
  );
}
