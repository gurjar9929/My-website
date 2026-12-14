import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDatabaseUrlAvailable,
  resetSuperAdminPassword,
  type AdminPasswordResetStore,
  type AdminPasswordResetTransaction,
  type ResettableAdminAccount,
} from "../src/auth/admin-password-reset.ts";
import { verifyPassword } from "../src/auth/password.ts";

const targetAdminId = "00000000-0000-4000-8000-000000000001";
const otherAdminId = "00000000-0000-4000-8000-000000000002";
const validPassword = "a".repeat(20);

test("requires DATABASE_URL before reset can proceed", () => {
  assert.throws(
    () => assertDatabaseUrlAvailable(undefined),
    /DATABASE_URL is unavailable/i,
  );
  assert.throws(
    () => assertDatabaseUrlAvailable("  "),
    /DATABASE_URL is unavailable/i,
  );
  assert.doesNotThrow(() => assertDatabaseUrlAvailable("postgresql://configured"));
});

type FakeSession = {
  adminId: string;
  revokedAt: Date | null;
};

type FakeAccount = ResettableAdminAccount & {
  passwordHash: string;
  email: string;
};

function createFakeStore(options: {
  account?: FakeAccount | null;
  sessions?: FakeSession[];
  failRevocation?: boolean;
} = {}) {
  let state = {
    account: options.account === undefined
      ? {
          id: targetAdminId,
          role: "admin",
          isActive: true,
          email: "private@example.invalid",
          passwordHash: "old-hash",
        }
      : options.account,
    sessions: (options.sessions ?? [
      { adminId: targetAdminId, revokedAt: null },
    ]).map((session) => ({ ...session })),
  };
  let transactionCount = 0;

  const store: AdminPasswordResetStore = {
    async transaction<T>(
      work: (transaction: AdminPasswordResetTransaction) => Promise<T>,
    ): Promise<T> {
      transactionCount += 1;
      const draft = {
        account: state.account ? { ...state.account } : null,
        sessions: state.sessions.map((session) => ({ ...session })),
      };
      const transaction: AdminPasswordResetTransaction = {
        async findAdminForUpdate(adminId) {
          return draft.account?.id === adminId
            ? {
                id: draft.account.id,
                role: draft.account.role,
                isActive: draft.account.isActive,
              }
            : null;
        },
        async updatePasswordHash(adminId, passwordHash) {
          if (!draft.account || draft.account.id !== adminId) {
            throw new Error("Unexpected fake account update.");
          }
          draft.account.passwordHash = passwordHash;
        },
        async revokeActiveSessions(adminId, revokedAt) {
          if (options.failRevocation) throw new Error("Fake revoke failure.");
          let count = 0;
          for (const session of draft.sessions) {
            if (session.adminId === adminId && session.revokedAt === null) {
              session.revokedAt = revokedAt;
              count += 1;
            }
          }
          return count;
        },
      };

      const result = await work(transaction);
      state = draft;
      return result;
    },
  };

  return {
    store,
    get state() {
      return state;
    },
    get transactionCount() {
      return transactionCount;
    },
  };
}

function reset(store: AdminPasswordResetStore, options: {
  password?: string;
  confirmation?: string;
  confirmReset?: () => Promise<boolean>;
  hashPassword?: (password: string) => Promise<string>;
} = {}) {
  return resetSuperAdminPassword({
    store,
    adminId: targetAdminId,
    password: options.password ?? validPassword,
    confirmation: options.confirmation ?? validPassword,
    confirmReset: options.confirmReset ?? (async () => true),
    hashPassword: options.hashPassword ?? (async () => "scrypt$fresh$hash"),
    now: () => new Date("2026-12-13T00:00:00.000Z"),
  });
}

test("updates only the target Admin password hash", async () => {
  const fake = createFakeStore();
  await reset(fake.store);

  assert.equal(fake.state.account?.passwordHash, "scrypt$fresh$hash");
  assert.equal(fake.state.account?.email, "private@example.invalid");
  assert.equal(fake.state.account?.role, "admin");
  assert.equal(fake.state.account?.isActive, true);
});

test("uses the existing scrypt helper for the reset hash", async () => {
  const fake = createFakeStore();

  await resetSuperAdminPassword({
    store: fake.store,
    adminId: targetAdminId,
    password: validPassword,
    confirmation: validPassword,
    confirmReset: async () => true,
  });

  const passwordHash = fake.state.account?.passwordHash ?? "";
  assert.match(passwordHash, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  assert.equal(await verifyPassword(validPassword, passwordHash), true);
});

test("rejects a missing or mismatched target account without writes", async () => {
  for (const account of [
    null,
    {
      id: otherAdminId,
      role: "admin",
      isActive: true,
      email: "other@example.invalid",
      passwordHash: "old-hash",
    },
    {
      id: targetAdminId,
      role: "editor",
      isActive: true,
      email: "editor@example.invalid",
      passwordHash: "old-hash",
    },
  ]) {
    const fake = createFakeStore({ account });
    await assert.rejects(reset(fake.store), /configured account|not found/i);
    assert.equal(fake.state.account?.passwordHash ?? null, account?.passwordHash ?? null);
    assert.equal(fake.transactionCount, 1);
  }
});

test("rejects an inactive Super Admin without writes", async () => {
  const fake = createFakeStore({
    account: {
      id: targetAdminId,
      role: "admin",
      isActive: false,
      email: "private@example.invalid",
      passwordHash: "old-hash",
    },
  });

  await assert.rejects(reset(fake.store), /inactive/i);
  assert.equal(fake.state.account?.passwordHash, "old-hash");
  assert.equal(fake.state.sessions[0].revokedAt, null);
});

test("validates minimum password length and matching confirmation before transaction", async () => {
  const fake = createFakeStore();
  let hashCalls = 0;

  await assert.rejects(
    reset(fake.store, {
      password: "a".repeat(19),
      confirmation: "a".repeat(19),
      hashPassword: async () => {
        hashCalls += 1;
        return "unused";
      },
    }),
    /at least 20 characters/i,
  );
  await assert.rejects(
    reset(fake.store, {
      password: validPassword,
      confirmation: "b".repeat(20),
      hashPassword: async () => {
        hashCalls += 1;
        return "unused";
      },
    }),
    /do not match/i,
  );

  assert.equal(fake.transactionCount, 0);
  assert.equal(hashCalls, 0);
});

test("revokes all unrevoked sessions for the target Admin only", async () => {
  const oldRevocation = new Date("2026-12-01T00:00:00.000Z");
  const fake = createFakeStore({
    sessions: [
      { adminId: targetAdminId, revokedAt: null },
      { adminId: targetAdminId, revokedAt: oldRevocation },
      { adminId: otherAdminId, revokedAt: null },
    ],
  });

  const result = await reset(fake.store);

  assert.equal(result.revokedSessionCount, 1);
  assert.deepEqual(fake.state.sessions.map((session) => session.revokedAt), [
    new Date("2026-12-13T00:00:00.000Z"),
    oldRevocation,
    null,
  ]);
});

test("declined confirmation does not begin a transaction", async () => {
  const fake = createFakeStore();

  await assert.rejects(
    reset(fake.store, { confirmReset: async () => false }),
    /confirmation was not accepted/i,
  );
  assert.equal(fake.transactionCount, 0);
  assert.equal(fake.state.account?.passwordHash, "old-hash");
});

test("rolls back password update if session revocation fails", async () => {
  const fake = createFakeStore({ failRevocation: true });

  await assert.rejects(reset(fake.store), /fake revoke failure/i);
  assert.equal(fake.state.account?.passwordHash, "old-hash");
  assert.equal(fake.state.sessions[0].revokedAt, null);
});
