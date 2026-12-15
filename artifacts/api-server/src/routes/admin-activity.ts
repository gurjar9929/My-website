import { Router, type IRouter } from "express";
import {
  listRecentAdminActivity,
  type AdminActivityItem,
} from "../content/activity-service.ts";
import { createRequireAdmin } from "./admin-auth.ts";
import { findAdminBySession } from "../auth/service.ts";

type AdminActivityDependencies = {
  findBySession: typeof findAdminBySession;
  list: () => Promise<AdminActivityItem[]>;
};

export function createAdminActivityRouter(
  overrides: Partial<AdminActivityDependencies> = {},
): IRouter {
  const findBySession = overrides.findBySession ?? findAdminBySession;
  const list = overrides.list ?? listRecentAdminActivity;
  const router = Router();
  const requireAdmin = createRequireAdmin(findBySession);

  router.get("/", requireAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      res.json({ items: await list() });
    } catch (error) {
      req.log.error(
        {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Admin activity read failed",
      );
      res.status(503).json({
        error: "Recent activity is temporarily unavailable.",
      });
    }
  });

  return router;
}
