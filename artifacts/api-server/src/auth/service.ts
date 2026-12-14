import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  adminSessions,
  adminUsers,
  requireDb,
} from "@workspace/db";
import { hashPassword, verifyPassword } from "./password.ts";

export type AdminIdentity = {
  id: string;
  name: string;
  email: string;
  role: "admin";
};

const rawTtl = process.env["SESSION_TTL_SECONDS"];
const sessionTtlSeconds = rawTtl ? Number(rawTtl) : 28_800;
if (
  !Number.isInteger(sessionTtlSeconds) ||
  sessionTtlSeconds < 600 ||
  sessionTtlSeconds > 2_592_000
) {
  throw new Error("SESSION_TTL_SECONDS must be an integer between 600 and 2592000.");
}

export const sessionCookieName =
  process.env["SESSION_COOKIE_NAME"] || "portfolio_admin_session";

export function getSessionCookieSettings() {
  const sameSite = process.env["SESSION_COOKIE_SAME_SITE"] || "lax";
  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("SESSION_COOKIE_SAME_SITE must be strict, lax, or none.");
  }

  const secure = process.env["NODE_ENV"] === "production" || sameSite === "none";
  return {
    httpOnly: true,
    secure,
    sameSite: sameSite as "strict" | "lax" | "none",
    path: "/api/admin",
    maxAge: sessionTtlSeconds * 1000,
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function authenticateAdmin(
  email: string,
  password: string,
): Promise<AdminIdentity | null> {
  const database = requireDb();
  const normalizedEmail = email.trim().toLowerCase();
  const [user] = await database
    .select({
      id: adminUsers.id,
      name: adminUsers.name,
      email: adminUsers.email,
      passwordHash: adminUsers.passwordHash,
      role: adminUsers.role,
      isActive: adminUsers.isActive,
    })
    .from(adminUsers)
    .where(eq(adminUsers.email, normalizedEmail))
    .limit(1);

  if (
    !user ||
    !user.isActive ||
    user.role !== "admin" ||
    !(await verifyPassword(password, user.passwordHash))
  ) {
    return null;
  }

  await database
    .update(adminUsers)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(adminUsers.id, user.id));

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: "admin",
  };
}

export async function createAdminSession(
  adminUserId: string,
  ipAddress: string | null,
  userAgent: string | null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionTtlSeconds * 1000);
  await requireDb().insert(adminSessions).values({
    adminUserId,
    tokenHash: hashToken(token),
    expiresAt,
    ipAddress,
    userAgent,
  });
  return { token, expiresAt };
}

export async function findAdminBySession(
  token: string,
): Promise<AdminIdentity | null> {
  const [session] = await requireDb()
    .select({
      id: adminUsers.id,
      name: adminUsers.name,
      email: adminUsers.email,
      role: adminUsers.role,
    })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
    .where(
      and(
        eq(adminSessions.tokenHash, hashToken(token)),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, new Date()),
        eq(adminUsers.isActive, true),
        eq(adminUsers.role, "admin"),
      ),
    )
    .limit(1);

  return session?.role === "admin"
    ? { id: session.id, name: session.name, email: session.email, role: "admin" }
    : null;
}

export async function revokeAdminSession(token: string): Promise<void> {
  await requireDb()
    .update(adminSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(adminSessions.tokenHash, hashToken(token)),
        isNull(adminSessions.revokedAt),
      ),
    );
}

export async function changeAdminPassword(
  adminUserId: string,
  currentPassword: string,
  newPassword: string,
): Promise<boolean> {
  const database = requireDb();
  const [user] = await database
    .select({ passwordHash: adminUsers.passwordHash })
    .from(adminUsers)
    .where(and(eq(adminUsers.id, adminUserId), eq(adminUsers.role, "admin")))
    .limit(1);
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    return false;
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await database.transaction(async (transaction) => {
    await transaction
      .update(adminUsers)
      .set({ passwordHash, updatedAt: now })
      .where(eq(adminUsers.id, adminUserId));
    await transaction
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(adminSessions.adminUserId, adminUserId),
          isNull(adminSessions.revokedAt),
        ),
      );
  });
  return true;
}

export function hashAdminSessionToken(token: string): string {
  return hashToken(token);
}
