import { useState } from "react";
import {
  FolderKanban,
  FileText,
  Inbox,
  LayoutDashboard,
  Layers3,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import type { AdminUser } from "@/lib/admin-auth-api";

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AdminLayout({
  user,
  children,
}: {
  user: AdminUser;
  children: React.ReactNode;
}) {
  const { logout } = useAdminAuth();
  const [location, setLocation] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const navigationItems = [
    { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/profile", label: "Profile / About", icon: UserRound },
    { href: "/admin/projects", label: "Projects", icon: FolderKanban },
    { href: "/admin/services", label: "Services", icon: Layers3 },
    { href: "/admin/skills", label: "Skills", icon: Sparkles },
    { href: "/admin/testimonials", label: "Testimonials", icon: Star },
    { href: "/admin/articles", label: "Blog / Articles", icon: FileText },
    { href: "/admin/inquiries", label: "Contact inquiries", icon: Inbox },
  ];
  const currentTitle =
    navigationItems.find((item) => item.href === location)?.label ?? "Admin";

  async function handleLogout() {
    setLogoutError("");
    setLoggingOut(true);
    try {
      await logout();
      setLocation("/admin/login");
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : "Unable to sign out. Please retry.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  const navigation = (
    <>
      <div className="admin-sidebar__brand">
        <div className="admin-sidebar__logo">
          <ShieldCheck aria-hidden="true" />
        </div>
        <div className="admin-sidebar__brand-copy">
          <p className="admin-sidebar__brand-name">HELLO-THERE</p>
          <p className="admin-sidebar__brand-caption">Admin workspace</p>
        </div>
        <button
          aria-label="Close navigation"
          className="admin-sidebar__close"
          onClick={() => setMobileOpen(false)}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </div>

      <p className="admin-sidebar__section-label">Workspace</p>
      {navigationItems.map(({ href, label, icon: Icon }) => {
        const active = location === href;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`admin-sidebar__link ${
              active ? "admin-sidebar__link--active" : ""
            }`}
            href={href}
            key={href}
            onClick={() => setMobileOpen(false)}
          >
            <Icon aria-hidden="true" className="admin-sidebar__link-icon" />
            {label}
          </Link>
        );
      })}

      <div className="admin-sidebar__note">
        <p className="admin-sidebar__note-title">Portfolio content</p>
        <p className="admin-sidebar__note-copy">
          Manage portfolio content and incoming project inquiries.
        </p>
      </div>

      <div className="admin-sidebar__footer">
        <div className="admin-sidebar__user">
          <div className="admin-sidebar__avatar">
            {initials(user.name)}
          </div>
          <div className="admin-sidebar__user-copy">
            <p className="admin-sidebar__user-name">{user.name}</p>
            <p className="admin-sidebar__user-role">Super Admin</p>
          </div>
        </div>
        <button
          className="admin-sidebar__logout"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
          type="button"
        >
          <LogOut aria-hidden="true" className="admin-sidebar__link-icon" />
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </>
  );

  return (
    <div className="admin-shell">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="admin-sidebar-scrim"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}
      <aside
        className={`admin-sidebar ${
          mobileOpen ? "admin-sidebar--open" : ""
        }`}
      >
        {navigation}
      </aside>

      <div className="admin-content">
        <header className="admin-topbar">
          <div className="admin-topbar__group">
            <button
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              className="admin-topbar__menu"
              onClick={() => setMobileOpen((open) => !open)}
              type="button"
            >
              {mobileOpen ? (
                <X aria-hidden="true" />
              ) : (
                <Menu aria-hidden="true" />
              )}
            </button>
            <div className="admin-topbar__context">
              <p className="admin-topbar__eyebrow">Admin workspace</p>
              <p className="admin-topbar__title">{currentTitle}</p>
            </div>
          </div>
          <div className="admin-topbar__identity">
            <span className="admin-topbar__status-dot" />
            <span className="admin-topbar__identity-copy">
              Signed in as {user.email}
            </span>
          </div>
        </header>

        <main className="admin-main">
          {logoutError && (
            <div
              className="admin-alert admin-alert--error"
              role="alert"
            >
              {logoutError}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
