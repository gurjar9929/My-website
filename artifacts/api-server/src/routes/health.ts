import { Router, type IRouter } from "express";
import { checkDatabaseConnection } from "@workspace/db";
import { logger } from "../lib/logger.ts";

export function createHealthRouter(
  checkDatabase: () => Promise<void> = checkDatabaseConnection,
): IRouter {
  const router: IRouter = Router();

  router.get("/healthz", (_req, res) => {
    res.json({ status: "ok" });
  });

  router.get("/health/database", async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ status: "connected" });
    } catch {
      logger.warn("Database health check failed");
      res.status(503).json({ status: "disconnected" });
    }
  });

  return router;
}

export default createHealthRouter();
