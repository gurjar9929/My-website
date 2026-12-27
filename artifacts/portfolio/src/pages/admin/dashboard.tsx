import { useEffect, useState } from "react";
import {
  Activity,
  Briefcase,
  ChevronRight,
  FolderKanban,
  Image,
  Inbox,
  Layers3,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Link } from "wouter";
import { AdminRouteGuard } from "@/components/admin/admin-route-guard";
import { AdminLayout } from "@/components/admin/admin-layout";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import {
  fetchAdminActivity,
  type AdminActivityItem,
} from "@/lib/admin-activity-api";
import {
  fetchAdminInquiryStats,
  type AdminInquiryStats,
} from "@/lib/admin-inquiries-api";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
const inquiryMetrics = [
  { key: "total", label: "Total inquiries", icon: Inbox },
  { key: "new", label: "New inquiries", icon: Inbox },
  { key: "replied", label: "Replied", icon: Activity },
  { key: "archived", label: "Archived", icon: ShieldCheck },
] as const;

function getActivityIcon(kind: AdminActivityItem["kind"]) {
  switch (kind) {
    case "project_created":
    case "project_updated":
      return FolderKanban;
    case "media_uploaded":
      return Image;
    case "profile_saved":
    case "profile_updated":
      return UserRound;
    case "inquiry_received":
    case "inquiry_updated":
      return Inbox;
    case "service_created":
    case "service_updated":
      return Briefcase;
    case "skill_created":
    case "skill_updated":
      return Sparkles;
    default:
      return Activity;
  }
}

function AdminDashboardContent() {
  const { state } = useAdminAuth();
  const [stats, setStats] = useState<AdminInquiryStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [activity, setActivity] = useState<AdminActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [activityRefresh, setActivityRefresh] = useState(0);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    let active = true;
    setStatsLoading(true);
    setStatsError("");
    void fetchAdminInquiryStats(apiBaseUrl)
      .then((result) => {
        if (active) setStats(result);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatsError(
          error instanceof Error
            ? error.message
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

  useEffect(() => {
    if (state.status !== "authenticated") return;
    let active = true;
    setActivityLoading(true);
    setActivityError("");
    void fetchAdminActivity(apiBaseUrl)
      .then((items) => {
        if (active) setActivity(items);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setActivityError(
          error instanceof Error
            ? error.message
            : "Unable to load recent activity.",
        );
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activityRefresh, state.status]);

  if (state.status !== "authenticated") {
    return null;
  }

  const { user } = state;
  return (
    <AdminLayout user={user}>
      <div className="admin-dashboard__heading">
        <div className="admin-dashboard__intro">
          <p className="admin-dashboard__eyebrow">
            Workspace overview
          </p>
          <h1 className="admin-dashboard__title">
            Good to see you, {user.name.split(" ")[0]}
          </h1>
          <p className="admin-dashboard__description">
            Review real contact inquiries stored by your portfolio website.
          </p>
        </div>
        <div className="admin-dashboard__badge">
          <ShieldCheck aria-hidden="true" />
          Authenticated
        </div>
      </div>

      <section
        aria-labelledby="metrics-heading"
        className="admin-panel admin-dashboard__metrics"
      >
        <div className="admin-dashboard__metrics-heading">
          <div>
            <h2 className="admin-panel__title" id="metrics-heading">
              Inquiry overview
            </h2>
            <p className="admin-panel__subtitle">
              Counts are loaded directly from the inquiry database.
            </p>
          </div>
          <span className="admin-dashboard__note">
            Live database data
          </span>
        </div>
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
        <div className="admin-dashboard__metric-grid admin-dashboard__metric-grid--inquiries">
          {inquiryMetrics.map(({ icon: Icon, key, label }) => (
            <div className="admin-metric" key={label}>
              <div className="admin-metric__icon">
                <Icon aria-hidden="true" />
              </div>
              <div className="admin-metric__copy">
                <p className="admin-metric__label">{label}</p>
                <p className="admin-metric__value">
                  {stats ? stats[key] : statsLoading ? "…" : "—"}
                </p>
              </div>
            </div>
          ))}
        </div>
        <Link
          className="admin-button admin-button--secondary admin-dashboard__manage"
          href="/admin/inquiries"
        >
          Manage contact inquiries
        </Link>
      </section>

      <div className="admin-dashboard__lower-grid">
        <section className="admin-panel">
          <div className="admin-panel__heading">
            <div className="admin-panel__icon">
              <Activity aria-hidden="true" />
            </div>
            <div className="admin-panel__heading-copy">
              <h2 className="admin-panel__title">
                Recent activity
              </h2>
              <p className="admin-panel__subtitle">Portfolio updates and inquiries</p>
            </div>
          </div>
          {activityError && (
            <div className="admin-alert admin-alert--error" role="alert">
              {activityError}
              <button
                className="admin-content-retry"
                onClick={() => setActivityRefresh((value) => value + 1)}
                type="button"
              >
                Retry
              </button>
            </div>
          )}
          {activityLoading ? (
            <div className="admin-activity-loading" role="status">
              <span className="admin-spinner" aria-hidden="true" />
              Loading recent activity…
            </div>
          ) : activity.length > 0 ? (
            <ol aria-label="Recent activity" className="admin-activity-list">
              {activity.map((item) => {
                const ActivityIcon = getActivityIcon(item.kind);
                const content = (
                  <>
                    <span className="admin-activity-item__icon">
                      <ActivityIcon aria-hidden="true" />
                    </span>
                    <span className="admin-activity-item__content">
                      <span className="admin-activity-item__title">
                        {item.title}
                      </span>
                      <span className="admin-activity-item__detail">
                        {item.detail}
                      </span>
                      <time
                        className="admin-activity-item__time"
                        dateTime={item.occurredAt}
                      >
                        {new Intl.DateTimeFormat(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(item.occurredAt))}
                      </time>
                    </span>
                    {item.href && (
                      <ChevronRight
                        aria-hidden="true"
                        className="admin-activity-item__chevron"
                      />
                    )}
                  </>
                );

                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link
                        className="admin-activity-item"
                        href={item.href}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div className="admin-activity-item">
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : activityError ? null : (
            <div className="admin-empty-state" role="status">
              <p className="admin-empty-state__title">
                No recent activity yet
              </p>
              <p className="admin-empty-state__description">
                Activity will appear here when portfolio records are created
                or updated.
              </p>
            </div>
          )}
        </section>

        <section className="admin-account-panel">
          <div className="admin-panel__heading">
            <div className="admin-account-panel__icon">
              <ShieldCheck aria-hidden="true" />
            </div>
            <div className="admin-panel__heading-copy">
              <p className="admin-account-panel__eyebrow">Account access</p>
              <h2 className="admin-account-panel__title">Super Admin</h2>
            </div>
          </div>
          <p className="admin-account-panel__email">{user.email}</p>
          <p className="admin-account-panel__description">
            Your session is verified by the API. Sign out from the navigation
            when you finish managing the site.
          </p>
        </section>
      </div>
    </AdminLayout>
  );
}

export default function AdminDashboardPage() {
  return (
    <AdminRouteGuard>
      <AdminDashboardContent />
    </AdminRouteGuard>
  );
}
