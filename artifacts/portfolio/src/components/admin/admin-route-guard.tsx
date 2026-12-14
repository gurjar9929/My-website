import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import { getAdminRouteDecision } from "@/lib/admin-auth-state";

export function AdminRouteGuard({ children }: { children: ReactNode }) {
  const { state, restore } = useAdminAuth();
  const [, setLocation] = useLocation();
  const decision = getAdminRouteDecision(state.status);

  useEffect(() => {
    if (state.status === "idle") {
      void restore();
    }
  }, [restore, state.status]);

  useEffect(() => {
    if (decision === "redirect") {
      setLocation("/admin/login");
    }
  }, [decision, setLocation]);

  if (decision === "render") {
    return children;
  }

  if (decision === "retry") {
    return (
      <main className="admin-state admin-state--error">
        <section className="admin-state__card">
          <h1 className="admin-state__title">
            Session check unavailable
          </h1>
          <p className="admin-state__message">
            {state.status === "error"
              ? state.message
              : "Unable to verify your admin session."}
          </p>
          <button
            className="admin-button admin-button--primary admin-state__retry"
            onClick={() => void restore()}
            type="button"
          >
            Retry
          </button>
        </section>
      </main>
    );
  }

  return (
    <main aria-live="polite" className="admin-state admin-state--loading">
      <div className="admin-state__loading">
        <span className="admin-spinner" aria-hidden="true" />
        <span>Checking your admin session…</span>
      </div>
    </main>
  );
}
