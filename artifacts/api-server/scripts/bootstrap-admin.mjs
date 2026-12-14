import { sql } from "drizzle-orm";
import { adminUsers, requireDb } from "@workspace/db";
import { hashPassword } from "../src/auth/password.ts";

const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim();
const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;

if (!name || name.length > 120 || !email || !password || password.length < 12) {
  throw new Error(
    "Set ADMIN_BOOTSTRAP_NAME, ADMIN_BOOTSTRAP_EMAIL, and an ADMIN_BOOTSTRAP_PASSWORD of at least 12 characters in the process environment.",
  );
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
  throw new Error("ADMIN_BOOTSTRAP_EMAIL must be a valid email address.");
}

const database = requireDb();
const passwordHash = await hashPassword(password);

try {
  const created = await database.transaction(async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext('hello-there-super-admin-bootstrap'))`,
    );
    const [existingAdmin] = await transaction
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(sql`${adminUsers.role} = 'admin'`)
      .limit(1);
    if (existingAdmin) {
      throw new Error("A Super Admin already exists; bootstrap can only run once.");
    }

    const [newAdmin] = await transaction
      .insert(adminUsers)
      .values({ name, email, passwordHash, role: "admin" })
      .returning({ id: adminUsers.id });
    if (!newAdmin) {
      throw new Error("Super Admin account creation returned no record.");
    }
    return newAdmin;
  });

  console.log(`Super Admin created successfully (id: ${created.id}).`);
} finally {
  const { closeDatabase } = await import("@workspace/db");
  await closeDatabase();
}
