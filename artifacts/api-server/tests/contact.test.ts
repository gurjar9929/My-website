import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import { parseTrustProxyHops } from "../src/lib/trust-proxy.ts";
import {
  ContactRateLimitExceededError,
  ContactRateLimitStorageError,
  createContactRouter,
  getContactRateLimitConfig,
  normalizeContactRateLimitTimestamp,
  persistContactInquiry,
  type ContactPersistInput,
} from "../src/routes/contact.ts";

const validSubmission = {
  fullName: "Ada Lovelace",
  email: "ADA@example.com",
  phone: "+1 555 123 4567",
  company: "Analytical Engines",
  service: "Portfolio Website",
  message: "I would like to discuss a new project.",
  honeypot: "",
};

function createTestPersistStore(max: number) {
  const requests = new Map<string, number[]>();
  return async (submission: ContactPersistInput) => {
    const now = Date.now();
    const timestamps = requests.get(submission.ipAddress) ?? [];
    if (timestamps.length >= max) {
      throw new ContactRateLimitExceededError(60);
    }
    requests.set(submission.ipAddress, [...timestamps, now]);
    return "created" as const;
  };
}

function createTestConsumeStore(max: number) {
  const requests = new Map<string, number>();
  return async (ipAddress: string) => {
    const count = requests.get(ipAddress) ?? 0;
    if (count >= max) {
      throw new ContactRateLimitExceededError(60);
    }
    requests.set(ipAddress, count + 1);
  };
}

function createTestDuplicateStore(max: number) {
  const requests = new Map<string, number>();
  return async (submission: ContactPersistInput) => {
    const count = requests.get(submission.ipAddress) ?? 0;
    if (count >= max) {
      throw new ContactRateLimitExceededError(60);
    }
    requests.set(submission.ipAddress, count + 1);
    return "duplicate" as const;
  };
}

function createRateLimitTransaction(
  options: {
    existingRecord?: Record<string, unknown>;
    baseline?: { count: number; oldest: unknown };
    duplicate?: boolean;
  },
  onWrite?: (operation: "insert" | "update") => void,
) {
  return {
    execute: async () => {},
    select: (columns: Record<string, unknown>) => ({
      from: () => ({
        where: () => {
          if ("id" in columns) {
            return {
              limit: async () =>
                options.duplicate ? [{ id: "duplicate-id" }] : [],
            };
          }
          if ("value" in columns) {
            return {
              limit: async () =>
                options.existingRecord
                  ? [{ value: options.existingRecord }]
                  : [],
            };
          }
          return {
            limit: async () =>
              options.baseline
                ? [
                    {
                      count: options.baseline.count,
                      oldest: options.baseline.oldest,
                    },
                  ]
                : [{ count: 0, oldest: null }],
          };
        },
      }),
    }),
    insert: () => ({
      values: async () => onWrite?.("insert"),
    }),
    update: () => ({
      set: () => ({
        where: async () => onWrite?.("update"),
      }),
    }),
  };
}

async function withContactServer(
  dependencies: NonNullable<Parameters<typeof createContactRouter>[0]>,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.set("trust proxy", 1);
  app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  app.use(express.json());
  app.use("/api", createContactRouter(dependencies));

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Test HTTP server did not bind to a TCP port");
  }

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }
}

test("valid contact submission is persisted before returning success", async () => {
  let persisted: Record<string, unknown> | undefined;
  let notificationCount = 0;
  const events: string[] = [];

  await withContactServer(
    {
      persistInquiry: async (submission) => {
        persisted = submission;
        events.push("persist");
        return "created";
      },
      sendNotifications: async () => {
        notificationCount += 1;
        events.push("notify");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Your inquiry has been received.",
      });
    },
  );

  assert.equal(persisted?.email, "ada@example.com");
  assert.equal(persisted?.ipAddress, "127.0.0.1");
  assert.equal("honeypot" in (persisted ?? {}), false);
  assert.equal(notificationCount, 1);
  assert.deepEqual(events, ["persist", "notify"]);
});

test("requests within the allowed limit are accepted", async () => {
  await withContactServer(
    {
      persistInquiry: createTestPersistStore(5),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      for (let request = 0; request < 5; request += 1) {
        const response = await fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": "198.51.100.10",
          },
          body: JSON.stringify({
            ...validSubmission,
            message: `Request ${request}: I would like to discuss a project.`,
          }),
        });
        assert.equal(response.status, 201);
      }
    },
  );
});

test("database-backed limit accepts requests below the configured maximum", async () => {
  let insertCalls = 0;
  let updateCalls = 0;
  const transaction = createRateLimitTransaction(
    {
      existingRecord: {
        timestamps: [
          "2026-01-01T00:00:00Z",
          "2026-01-01T00:01:00Z",
          "2026-01-01T00:02:00Z",
          "2026-01-01T00:03:00Z",
        ],
        baselineCount: 0,
        baselineOldest: null,
      },
    },
    (operation) => {
      if (operation === "insert") insertCalls += 1;
      if (operation === "update") updateCalls += 1;
    },
  );

  const result = await persistContactInquiry(
    { ...validSubmission, ipAddress: "198.51.100.40" },
    async (operation) => operation(transaction as never),
    { max: 5, windowSeconds: 900 },
    () => new Date("2026-01-01T00:10:00Z"),
  );

  assert.equal(result, "created");
  assert.equal(insertCalls, 1);
  assert.equal(updateCalls, 1);
});

test("database-backed duplicate detection consumes the rate limit", async () => {
  let updateCalls = 0;
  const transaction = createRateLimitTransaction(
    {
      existingRecord: {
        timestamps: [],
        baselineCount: 0,
        baselineOldest: null,
      },
      duplicate: true,
    },
    (operation) => {
      if (operation === "update") updateCalls += 1;
    },
  );

  const result = await persistContactInquiry(
    { ...validSubmission, ipAddress: "198.51.100.43" },
    async (operation) => operation(transaction as never),
    { max: 5, windowSeconds: 900 },
    () => new Date("2026-01-01T00:10:00Z"),
  );

  assert.equal(result, "duplicate");
  assert.equal(updateCalls, 1);
});

test("database-backed limit rejects requests at the configured maximum", async () => {
  let insertCalls = 0;
  const transaction = createRateLimitTransaction(
    {
      existingRecord: {
        timestamps: [
          "2026-01-01T00:00:00Z",
          "2026-01-01T00:01:00Z",
          "2026-01-01T00:02:00Z",
          "2026-01-01T00:03:00Z",
          "2026-01-01T00:04:00Z",
        ],
        baselineCount: 0,
        baselineOldest: null,
      },
    },
    (operation) => {
      if (operation === "insert") insertCalls += 1;
    },
  );

  await assert.rejects(
    persistContactInquiry(
      { ...validSubmission, ipAddress: "198.51.100.41" },
      async (operation) => operation(transaction as never),
      { max: 5, windowSeconds: 900 },
      () => new Date("2026-01-01T00:10:00Z"),
    ),
    (error: unknown) =>
      error instanceof ContactRateLimitExceededError &&
      error.retryAfterSeconds === 300,
  );
  assert.equal(insertCalls, 0);
});

test("database-backed rate-limit query failures fail closed", async () => {
  const transaction = {
    execute: async () => {},
    select: (_columns: Record<string, unknown>) => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            throw new Error("private storage detail");
          },
        }),
      }),
    }),
  };

  await assert.rejects(
    persistContactInquiry(
      { ...validSubmission, ipAddress: "198.51.100.42" },
      async (operation) => operation(transaction as never),
      { max: 5, windowSeconds: 900 },
      () => new Date("2026-01-01T00:10:00Z"),
    ),
    ContactRateLimitStorageError,
  );
});

test("proxy hop configuration is explicit and rejects invalid values", () => {
  assert.equal(parseTrustProxyHops(undefined), 0);
  assert.equal(parseTrustProxyHops("1"), 1);
  assert.throws(() => parseTrustProxyHops("-1"));
  assert.throws(() => parseTrustProxyHops("not-a-number"));
});

test("contact rate-limit configuration uses safe defaults", () => {
  assert.deepEqual(getContactRateLimitConfig({}), {
    max: 5,
    windowSeconds: 900,
  });

  test("contact rate-limit timestamps accept Date and serialized timestamps", () => {
    const date = new Date("2026-01-01T00:00:00Z");
    assert.equal(
      normalizeContactRateLimitTimestamp(date).getTime(),
      date.getTime(),
    );
    assert.equal(
      normalizeContactRateLimitTimestamp("2026-01-01T00:00:00Z").getTime(),
      date.getTime(),
    );
    assert.throws(
      () => normalizeContactRateLimitTimestamp("not-a-date"),
      ContactRateLimitStorageError,
    );
  });
  assert.throws(() =>
    getContactRateLimitConfig({
      CONTACT_RATE_LIMIT_MAX: "0",
    }),
  );
});

test("an exceeded limit returns 429 with Retry-After", async () => {
  await withContactServer(
    {
      persistInquiry: createTestPersistStore(5),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      for (let request = 0; request < 5; request += 1) {
        await fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": "198.51.100.20",
          },
          body: JSON.stringify({
            ...validSubmission,
            message: `Request ${request}: I would like to discuss a project.`,
          }),
        });
      }

      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.20",
        },
        body: JSON.stringify(validSubmission),
      });
      const body = await response.text();

      assert.equal(response.status, 429);
      assert.equal(response.headers.get("retry-after"), "60");
      assert.deepEqual(JSON.parse(body), {
        error: "Too many requests. Please try again later.",
      });
      assert.doesNotMatch(body, /198\.51\.100\.20|storage|stack|DATABASE_URL/);
    },
  );
});

test("independent IP addresses receive independent limits", async () => {
  await withContactServer(
    {
      persistInquiry: createTestPersistStore(1),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const submit = (ip: string) =>
        fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": ip,
          },
          body: JSON.stringify(validSubmission),
        });

      assert.equal((await submit("198.51.100.30")).status, 201);
      assert.equal((await submit("198.51.100.30")).status, 429);
      assert.equal((await submit("198.51.100.31")).status, 201);
    },
  );
});

test("concurrent requests serialize against the same IP limit", async () => {
  await withContactServer(
    {
      persistInquiry: createTestPersistStore(5),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const responses = await Promise.all(
        Array.from({ length: 10 }, (_, request) =>
          fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Forwarded-For": "198.51.100.32",
            },
            body: JSON.stringify({
              ...validSubmission,
              message: `Concurrent request ${request}: discuss a project.`,
            }),
          }),
        ),
      );

      const statuses = responses.map((response) => response.status);
      assert.equal(statuses.filter((status) => status === 201).length, 5);
      assert.equal(statuses.filter((status) => status === 429).length, 5);
    },
  );
});

test("invalid inputs and a filled honeypot are rejected without persistence", async () => {
  let persistCalls = 0;
  let consumeCalls = 0;

  await withContactServer(
    {
      persistInquiry: async () => {
        persistCalls += 1;
        return "created";
      },
      consumeRateLimit: async () => {
        consumeCalls += 1;
      },
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      for (const body of [
        { ...validSubmission, email: "not-an-email" },
        { ...validSubmission, honeypot: "bot-filled" },
        { ...validSubmission, message: "short" },
      ]) {
        const response = await fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, "string");
      }
    },
  );

  assert.equal(persistCalls, 0);
  assert.equal(consumeCalls, 3);
});

test("repeated invalid payloads cannot bypass the rate limit", async () => {
  await withContactServer(
    {
      persistInquiry: async () => "created",
      consumeRateLimit: createTestConsumeStore(1),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const submit = () =>
        fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...validSubmission,
            email: "not-an-email",
          }),
        });

      assert.equal((await submit()).status, 400);
      assert.equal((await submit()).status, 429);
    },
  );
});

test("repeated honeypot requests cannot bypass the rate limit", async () => {
  await withContactServer(
    {
      persistInquiry: async () => "created",
      consumeRateLimit: createTestConsumeStore(1),
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const submit = () =>
        fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...validSubmission,
            honeypot: "bot-filled",
          }),
        });

      assert.equal((await submit()).status, 400);
      assert.equal((await submit()).status, 429);
    },
  );
});

test("duplicate submissions return success without sending another notification", async () => {
  let notificationCount = 0;

  await withContactServer(
    {
      persistInquiry: async () => "duplicate",
      sendNotifications: async () => {
        notificationCount += 1;
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        duplicate: true,
        message: "Your inquiry has already been received.",
      });
    },
  );

  assert.equal(notificationCount, 0);
});

test("repeated duplicate submissions consume the configured limit", async () => {
  let notificationCount = 0;

  await withContactServer(
    {
      persistInquiry: createTestDuplicateStore(1),
      sendNotifications: async () => {
        notificationCount += 1;
      },
    },
    async (baseUrl) => {
      const submit = () =>
        fetch(`${baseUrl}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validSubmission),
        });

      assert.equal((await submit()).status, 200);
      assert.equal((await submit()).status, 429);
    },
  );

  assert.equal(notificationCount, 0);
});

test("database failures return a sanitized service error", async () => {
  await withContactServer(
    {
      persistInquiry: async () => {
        throw new Error("database URL secret-value");
      },
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });
      const body = await response.text();

      assert.equal(response.status, 503);
      assert.deepEqual(JSON.parse(body), {
        error: "Unable to save your message right now.",
      });
      assert.doesNotMatch(body, /secret-value|stack|DATABASE_URL/);
    },
  );
});

test("rate-limit storage failures fail closed with a sanitized service error", async () => {
  await withContactServer(
    {
      persistInquiry: async () => {
        throw new ContactRateLimitStorageError();
      },
      sendNotifications: async () => {},
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });
      const body = await response.text();

      assert.equal(response.status, 503);
      assert.deepEqual(JSON.parse(body), {
        error: "Unable to save your message right now.",
      });
      assert.doesNotMatch(body, /storage|stack|DATABASE_URL|ipAddress/);
    },
  );
});

test("email failures do not report a persisted inquiry as failed", async () => {
  await withContactServer(
    {
      persistInquiry: async () => "created",
      sendNotifications: async () => {
        throw new Error("mock mail failure");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validSubmission),
      });

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Your inquiry has been received.",
      });
    },
  );
});
