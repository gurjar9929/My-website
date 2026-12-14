import { Router, type IRouter, type RequestHandler } from "express";
import { z } from "zod";
import {
  authenticateAdmin,
  changeAdminPassword,
  createAdminSession,
  findAdminBySession,
  getSessionCookieSettings,
  revokeAdminSession,
  sessionCookieName,
  type AdminIdentity,
} from "../auth/service.ts";

type AdminAuthDependencies = {
  authenticate: typeof authenticateAdmin;
  createSession: typeof createAdminSession;
  findBySession: typeof findAdminBySession;
  revokeSession: typeof revokeAdminSession;
  changePassword: typeof changeAdminPassword;
};

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(256),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(12).max(256),
});

const allowedOrigins = new Set(
  (process.env["ALLOWED_ORIGINS"] || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const maxLoginAttempts = 5;
const loginWindowMs = 15 * 60 * 1000;

function originIsAllowed(origin: string | undefined): boolean {
  return Boolean(origin && allowedOrigins.has(origin));
}

export const requireTrustedAdminOrigin: RequestHandler = (req, res, next) => {
  if (!originIsAllowed(req.get("origin"))) {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
};

function loginRateLimitKey(req: Parameters<RequestHandler>[0]): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

const rateLimitLogin: RequestHandler = (req, res, next) => {
  const key = loginRateLimitKey(req);
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (!attempt || attempt.resetAt <= now) {
    loginAttempts.set(key, { count: 0, resetAt: now + loginWindowMs });
  } else if (attempt.count >= maxLoginAttempts) {
    res.status(429).json({ error: "Too many login attempts. Try again later." });
    return;
  }
  next();
};

function recordFailedLogin(req: Parameters<RequestHandler>[0]): void {
  const key = loginRateLimitKey(req);
  const attempt = loginAttempts.get(key);
  if (attempt && attempt.resetAt > Date.now()) {
    attempt.count += 1;
  } else {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + loginWindowMs });
  }
}

export function createRequireAdmin(
  lookup: typeof findAdminBySession = findAdminBySession,
): RequestHandler {
  return async (req, res, next) => {
    const token = req.cookies?.[sessionCookieName];
    if (typeof token !== "string" || token.length < 32 || token.length > 128) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    try {
      const admin = await lookup(token);
      if (!admin) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      res.locals.adminUser = admin satisfies AdminIdentity;
      next();
    } catch (error) {
      req.log.error(
        { errorName: error instanceof Error ? error.name : "UnknownError" },
        "Admin session lookup failed",
      );
      res.status(503).json({ error: "Authentication is temporarily unavailable." });
    }
  };
}

export function createAdminAuthRouter(
  overrides: Partial<AdminAuthDependencies> = {},
): IRouter {
  const dependencies: AdminAuthDependencies = {
    authenticate: overrides.authenticate ?? authenticateAdmin,
    createSession: overrides.createSession ?? createAdminSession,
    findBySession: overrides.findBySession ?? findAdminBySession,
    revokeSession: overrides.revokeSession ?? revokeAdminSession,
    changePassword: overrides.changePassword ?? changeAdminPassword,
  };
  const router = Router();
  const requireAdmin = createRequireAdmin(dependencies.findBySession);

  router.post("/login", requireTrustedAdminOrigin, rateLimitLogin, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid email or password." });
      return;
    }

    try {
      const admin = await dependencies.authenticate(
        parsed.data.email,
        parsed.data.password,
      );
      if (!admin) {
        recordFailedLogin(req);
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      const session = await dependencies.createSession(
        admin.id,
        req.ip || req.socket.remoteAddress || null,
        req.get("user-agent") || null,
      );
      res.cookie(sessionCookieName, session.token, {
        ...getSessionCookieSettings(),
        expires: session.expiresAt,
      });
      res.json({ user: admin });
    } catch (error) {
      req.log.error(
        { errorName: error instanceof Error ? error.name : "UnknownError" },
        "Admin login failed",
      );
      res.status(503).json({ error: "Login is temporarily unavailable." });
    }
  });

  router.get("/me", createRequireAdmin(dependencies.findBySession), (_req, res) => {
    res.json({ user: res.locals.adminUser });
  });

  router.post("/logout", requireTrustedAdminOrigin, async (req, res) => {
    const token = req.cookies?.[sessionCookieName];
    try {
      if (typeof token === "string") {
        await dependencies.revokeSession(token);
      }
      res.clearCookie(sessionCookieName, getSessionCookieSettings());
      res.status(204).end();
    } catch (error) {
      req.log.error(
        { errorName: error instanceof Error ? error.name : "UnknownError" },
        "Admin logout failed",
      );
      res.status(503).json({ error: "Logout is temporarily unavailable." });
    }
  });

  router.post(
    "/password",
    requireTrustedAdminOrigin,
    requireAdmin,
    async (req, res) => {
      const parsed = passwordChangeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "New password must contain at least 12 characters.",
        });
        return;
      }

      try {
        const changed = await dependencies.changePassword(
          res.locals.adminUser.id,
          parsed.data.currentPassword,
          parsed.data.newPassword,
        );
        if (!changed) {
          res.status(400).json({ error: "Current password is incorrect." });
          return;
        }
        res.clearCookie(sessionCookieName, getSessionCookieSettings());
        res.status(204).end();
      } catch (error) {
        req.log.error(
          { errorName: error instanceof Error ? error.name : "UnknownError" },
          "Admin password change failed",
        );
        res.status(503).json({ error: "Password change is temporarily unavailable." });
      }
    },
  );

  return router;
}
