import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { createHealthRouter } from "../src/routes/health.ts";

async function withHealthServer(
  checkDatabase: () => Promise<void>,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use("/api", createHealthRouter(checkDatabase));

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

test("returns connected and keeps the general health route available (mocked)", async () => {
  let healthCheckCalls = 0;

  await withHealthServer(
    async () => {
      healthCheckCalls += 1;
    },
    async (baseUrl) => {
      const databaseResponse = await fetch(`${baseUrl}/api/health/database`);
      assert.equal(databaseResponse.status, 200);
      assert.deepEqual(await databaseResponse.json(), { status: "connected" });

      const healthResponse = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(healthResponse.status, 200);
      assert.deepEqual(await healthResponse.json(), { status: "ok" });
    },
  );

  assert.equal(healthCheckCalls, 1);
});

test("returns a sanitized 503 when the mocked database check fails", async () => {
  await withHealthServer(
    async () => {
      throw new Error("mock failure with secret-value");
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health/database`);
      const body = await response.text();

      assert.equal(response.status, 503);
      assert.deepEqual(JSON.parse(body), { status: "disconnected" });
      assert.doesNotMatch(body, /secret-value|stack|DATABASE_URL/);
    },
  );
});
