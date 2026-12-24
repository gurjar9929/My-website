import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { createSecurityHeadersMiddleware } from "../src/lib/security-headers.ts";

process.env["ALLOWED_ORIGINS"] = "http://localhost:5000";
process.env["TRUST_PROXY_HOPS"] = "0";
process.env["NODE_ENV"] = "test";

const { default: app } = await import("../src/app.ts");

async function withServer(
  serverApp: express.Express,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = serverApp.listen(0, "127.0.0.1");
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

test("API responses include API-appropriate security headers", async () => {
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/healthz`);
    const csp = response.headers.get("content-security-policy");

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-powered-by"), null);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("strict-transport-security"), null);
    assert.ok(csp);
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /base-uri 'none'/);
    assert.match(csp, /form-action 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /img-src 'self'/);
    assert.doesNotMatch(csp, /script-src 'self'/);
  });
});

test("HSTS is added only for production HTTPS requests", async () => {
  const productionApp = express();
  productionApp.set("trust proxy", 1);
  productionApp.use(createSecurityHeadersMiddleware("production"));
  productionApp.get("/", (_req, res) => res.json({ status: "ok" }));

  await withServer(productionApp, async (baseUrl) => {
    const secureResponse = await fetch(`${baseUrl}/`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(
      secureResponse.headers.get("strict-transport-security"),
      "max-age=31536000; includeSubDomains",
    );

    const insecureResponse = await fetch(`${baseUrl}/`);
    assert.equal(
      insecureResponse.headers.get("strict-transport-security"),
      null,
    );
  });
});

test("CORS keeps allowed origins and omits disallowed origins", async () => {
  await withServer(app, async (baseUrl) => {
    const allowed = await fetch(`${baseUrl}/api/healthz`, {
      headers: { Origin: "http://localhost:5000" },
    });
    assert.equal(
      allowed.headers.get("access-control-allow-origin"),
      "http://localhost:5000",
    );
    assert.equal(
      allowed.headers.get("access-control-allow-credentials"),
      "true",
    );

    const disallowed = await fetch(`${baseUrl}/api/healthz`, {
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(
      disallowed.headers.get("access-control-allow-origin"),
      null,
    );
    assert.equal(
      disallowed.headers.get("access-control-allow-credentials"),
      null,
    );
  });
});
