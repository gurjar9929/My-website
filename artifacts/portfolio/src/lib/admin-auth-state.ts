export type AdminAuthStatus =
  | "idle"
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

export type AdminRouteDecision =
  | "loading"
  | "render"
  | "redirect"
  | "retry";

export function getAdminRouteDecision(
  status: AdminAuthStatus,
): AdminRouteDecision {
  if (status === "authenticated") {
    return "render";
  }
  if (status === "unauthenticated") {
    return "redirect";
  }
  if (status === "error") {
    return "retry";
  }
  return "loading";
}
