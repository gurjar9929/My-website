import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import {
  createRequireAdmin,
  requireTrustedAdminOrigin,
} from "./admin-auth.ts";
import {
  archiveAdminInquiry,
  deleteAdminInquiry,
  getAdminInquiry,
  getAdminInquiryStats,
  listAdminInquiries,
  restoreAdminInquiry,
  updateAdminInquiryStatus,
  type InquiryListQuery,
} from "../inquiries/service.ts";
import { findAdminBySession } from "../auth/service.ts";
import { contentIdSchema } from "../content/validation.ts";

type InquiryRepository = {
  list: typeof listAdminInquiries;
  get: typeof getAdminInquiry;
  stats: typeof getAdminInquiryStats;
  updateStatus: typeof updateAdminInquiryStatus;
  archive: typeof archiveAdminInquiry;
  restore: typeof restoreAdminInquiry;
  delete: typeof deleteAdminInquiry;
};

type AdminInquiryDependencies = {
  findBySession: typeof findAdminBySession;
};

type AdminInquiryOverrides = {
  findBySession?: typeof findAdminBySession;
  inquiries?: Partial<InquiryRepository>;
};

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(200).default(""),
  status: z
    .enum(["all", "new", "read", "replied", "archived"])
    .default("all"),
});
const statusSchema = z.object({
  status: z.enum(["new", "read", "replied"]),
});

function validateId(value: unknown): string | null {
  const result = contentIdSchema.safeParse(value);
  return result.success ? result.data : null;
}

function reportInquiryError(
  req: Request,
  res: Response,
  error: unknown,
  operation: string,
): void {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code
      : undefined;
  req.log.error(
    {
      errorName: error instanceof Error ? error.name : "UnknownError",
      ...(code ? { databaseCode: code } : {}),
    },
    `Admin inquiry ${operation} failed`,
  );
  res.status(503).json({
    error: "Inquiry service is temporarily unavailable.",
  });
}

export function createAdminInquiriesRouter(
  overrides: AdminInquiryOverrides = {},
): IRouter {
  const dependencies: AdminInquiryDependencies = {
    findBySession: overrides.findBySession ?? findAdminBySession,
  };
  const inquiries: InquiryRepository = {
    list: listAdminInquiries,
    get: getAdminInquiry,
    stats: getAdminInquiryStats,
    updateStatus: updateAdminInquiryStatus,
    archive: archiveAdminInquiry,
    restore: restoreAdminInquiry,
    delete: deleteAdminInquiry,
    ...overrides.inquiries,
  };
  const router = Router();
  const requireAdmin = createRequireAdmin(dependencies.findBySession);

  router.get("/", requireAdmin, async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid inquiry list filters." });
      return;
    }

    try {
      const query: InquiryListQuery = parsed.data;
      res.json(await inquiries.list(query));
    } catch (error) {
      reportInquiryError(req, res, error, "list");
    }
  });

  router.get("/stats", requireAdmin, async (req, res) => {
    try {
      res.json({ stats: await inquiries.stats() });
    } catch (error) {
      reportInquiryError(req, res, error, "statistics");
    }
  });

  router.get("/:id", requireAdmin, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid inquiry ID." });
      return;
    }

    try {
      const item = await inquiries.get(id);
      if (!item) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ item });
    } catch (error) {
      reportInquiryError(req, res, error, "read");
    }
  });

  router.patch(
    "/:id/status",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      const parsed = statusSchema.safeParse(req.body);
      if (!id || !parsed.success) {
        res.status(400).json({ error: "Invalid inquiry status update." });
        return;
      }

      try {
        const result = await inquiries.updateStatus(
          id,
          parsed.data.status,
        );
        if (result.kind === "not_found") {
          res.status(404).json({ error: "Inquiry not found." });
          return;
        }
        if (result.kind === "archived") {
          res.status(409).json({
            error: "Restore this inquiry before changing its status.",
          });
          return;
        }
        res.json({ item: result.item });
      } catch (error) {
        reportInquiryError(req, res, error, "status update");
      }
    },
  );

  router.patch(
    "/:id/archive",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid inquiry ID." });
        return;
      }

      try {
        const item = await inquiries.archive(id);
        if (!item) {
          res.status(404).json({ error: "Inquiry not found." });
          return;
        }
        res.json({ item });
      } catch (error) {
        reportInquiryError(req, res, error, "archive");
      }
    },
  );

  router.patch(
    "/:id/restore",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid inquiry ID." });
        return;
      }

      try {
        const item = await inquiries.restore(id);
        if (!item) {
          res.status(404).json({ error: "Inquiry not found." });
          return;
        }
        res.json({ item });
      } catch (error) {
        reportInquiryError(req, res, error, "restore");
      }
    },
  );

  router.delete(
    "/:id",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const id = validateId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid inquiry ID." });
        return;
      }

      try {
        const deleted = await inquiries.delete(id);
        if (!deleted) {
          res.status(404).json({ error: "Inquiry not found." });
          return;
        }
        res.status(204).end();
      } catch (error) {
        reportInquiryError(req, res, error, "delete");
      }
    },
  );

  return router;
}
