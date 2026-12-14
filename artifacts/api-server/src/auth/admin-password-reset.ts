import { hashPassword as hashPasswordWithScrypt } from "./password.ts";

export const minimumAdminPasswordLength = 20;

export type ResettableAdminAccount = {
  id: string;
  role: string;
  isActive: boolean;
};

export type AdminPasswordResetTransaction = {
  findAdminForUpdate: (adminId: string) => Promise<ResettableAdminAccount | null>;
  updatePasswordHash: (adminId: string, passwordHash: string) => Promise<void>;
  revokeActiveSessions: (adminId: string, revokedAt: Date) => Promise<number>;
};

export type AdminPasswordResetStore = {
  transaction: <T>(
    work: (transaction: AdminPasswordResetTransaction) => Promise<T>,
  ) => Promise<T>;
};

export class AdminPasswordResetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminPasswordResetError";
  }
}

export function assertDatabaseUrlAvailable(
  databaseUrl: string | undefined,
): void {
  if (!databaseUrl?.trim()) {
    throw new AdminPasswordResetError(
      "DATABASE_URL is unavailable. Supply it through the process environment or repository-root .env file.",
    );
  }
}

export function assertResettableSuperAdmin(
  account: ResettableAdminAccount | null | undefined,
  expectedAdminId: string,
): asserts account is ResettableAdminAccount {
  if (!account) {
    throw new AdminPasswordResetError("The configured Super Admin account was not found.");
  }
  if (account.id !== expectedAdminId || account.role !== "admin") {
    throw new AdminPasswordResetError("The configured account is not the expected Super Admin.");
  }
  if (!account.isActive) {
    throw new AdminPasswordResetError("The Super Admin account is inactive.");
  }
}

export function validateAdminPasswordPair(
  password: string,
  confirmation: string,
): void {
  if (Array.from(password).length < minimumAdminPasswordLength) {
    throw new AdminPasswordResetError(
      `The new password must be at least ${minimumAdminPasswordLength} characters.`,
    );
  }
  if (password !== confirmation) {
    throw new AdminPasswordResetError("The entered passwords do not match.");
  }
}

export async function resetSuperAdminPassword(options: {
  store: AdminPasswordResetStore;
  adminId: string;
  password: string;
  confirmation: string;
  confirmReset: () => Promise<boolean>;
  hashPassword?: (password: string) => Promise<string>;
  now?: () => Date;
}): Promise<{ revokedSessionCount: number }> {
  const {
    store,
    adminId,
    password,
    confirmation,
    confirmReset,
    hashPassword = hashPasswordWithScrypt,
    now = () => new Date(),
  } = options;

  validateAdminPasswordPair(password, confirmation);
  const passwordHash = await hashPassword(password);

  if (!await confirmReset()) {
    throw new AdminPasswordResetError(
      "Reset confirmation was not accepted; no changes were made.",
    );
  }

  return store.transaction(async (transaction) => {
    const account = await transaction.findAdminForUpdate(adminId);
    assertResettableSuperAdmin(account, adminId);

    await transaction.updatePasswordHash(adminId, passwordHash);
    const revokedSessionCount = await transaction.revokeActiveSessions(
      adminId,
      now(),
    );
    return { revokedSessionCount };
  });
}
