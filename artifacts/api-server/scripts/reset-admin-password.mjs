import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  AdminPasswordResetError,
  assertDatabaseUrlAvailable,
  assertResettableSuperAdmin,
  resetSuperAdminPassword,
  validateAdminPasswordPair,
} from "../src/auth/admin-password-reset.ts";
import {
  HiddenTerminalInputError,
  readHiddenInput,
} from "../src/auth/hidden-terminal-input.ts";

const superAdminId = "3477d58f-ad93-4098-8187-5fc32bc818fe";

function safeFailureMessage(error) {
  if (error instanceof AdminPasswordResetError) return error.message;
  if (error instanceof HiddenTerminalInputError) return error.message;
  const errorName = error instanceof Error ? error.name : "UnknownError";
  return `Password reset failed (${errorName}); sensitive details were suppressed. Check the account state before retrying.`;
}

async function main() {
  let password = "";
  let confirmation = "";
  let exitCode = 0;
  let closeDatabase;

  try {
    const rootEnvPath = fileURLToPath(new URL("../../../.env", import.meta.url));
    if (existsSync(rootEnvPath)) {
      process.loadEnvFile(rootEnvPath);
    }
    assertDatabaseUrlAvailable(process.env.DATABASE_URL);

    const [{ and, eq, isNull }, dbModule] = await Promise.all([
      import("drizzle-orm"),
      import("@workspace/db"),
    ]);
    const {
      adminSessions,
      adminUsers,
      closeDatabase: closeDb,
      requireDb,
    } = dbModule;
    closeDatabase = closeDb;
    const database = requireDb();
    const [account] = await database
      .select({
        id: adminUsers.id,
        role: adminUsers.role,
        isActive: adminUsers.isActive,
      })
      .from(adminUsers)
      .where(eq(adminUsers.id, superAdminId))
      .limit(1);
    assertResettableSuperAdmin(account, superAdminId);
    console.log("Verified the configured Super Admin account is active.");

    password = await readHiddenInput(
      "New password (minimum 20 characters; input hidden): ",
    );
    confirmation = await readHiddenInput(
      "Confirm new password (input hidden): ",
    );
    validateAdminPasswordPair(password, confirmation);

    const store = {
      transaction: (work) =>
        database.transaction((transaction) =>
          work({
            findAdminForUpdate: async (adminId) => {
              const [target] = await transaction
                .select({
                  id: adminUsers.id,
                  role: adminUsers.role,
                  isActive: adminUsers.isActive,
                })
                .from(adminUsers)
                .where(eq(adminUsers.id, adminId))
                .for("update")
                .limit(1);
              return target ?? null;
            },
            updatePasswordHash: async (adminId, passwordHash) => {
              const updated = await transaction
                .update(adminUsers)
                .set({ passwordHash })
                .where(eq(adminUsers.id, adminId))
                .returning({ id: adminUsers.id });
              if (updated.length !== 1) {
                throw new Error("The verified account could not be updated.");
              }
            },
            revokeActiveSessions: async (adminId, revokedAt) => {
              const revoked = await transaction
                .update(adminSessions)
                .set({ revokedAt })
                .where(
                  and(
                    eq(adminSessions.adminUserId, adminId),
                    isNull(adminSessions.revokedAt),
                  ),
                )
                .returning({ id: adminSessions.id });
              return revoked.length;
            },
          }),
        ),
    };

    const result = await resetSuperAdminPassword({
      store,
      adminId: superAdminId,
      password,
      confirmation,
      confirmReset: async () =>
        (await readHiddenInput(
          "Type RESET to confirm (input hidden): ",
        )) === "RESET",
    });

    console.log(
      `Password reset completed; revoked ${result.revokedSessionCount} unrevoked session(s).`,
    );
  } catch (error) {
    console.error(safeFailureMessage(error));
    exitCode = 1;
  } finally {
    password = "";
    confirmation = "";
    if (closeDatabase) {
      try {
        await closeDatabase();
      } catch {
        console.error("Database connection cleanup failed.");
        exitCode = 1;
      }
    }
  }

  process.exitCode = exitCode;
}

await main();
