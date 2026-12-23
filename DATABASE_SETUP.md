# Database Setup

## Overview

The portfolio uses PostgreSQL with Drizzle ORM. Database schema source is:

- `lib/db/src/schema/index.ts`
- Drizzle configuration: `lib/db/drizzle.config.ts`
- Generated migrations: `lib/db/drizzle/`

The first generated migration is:

- `lib/db/drizzle/0000_tough_hellcat.sql`

The application does not apply migrations automatically. Both migrations have
been applied to the configured Neon database after explicit authorization:
`0000_tough_hellcat.sql` and the additive Phase 4 migration
`0001_bumpy_morlocks.sql`. A read-only verification confirmed both entries in
the migration ledger and the expected Phase 4 schema. Do not apply either
migration again to that database.

## Required Environment

The API reads `DATABASE_URL` from its process environment. The API package's
`start` script uses Node's built-in `--env-file-if-exists` option to load the
repository-root `.env` when present; `dev` builds and then invokes that start
script. Existing process/deployment environment variables take precedence.
The Vite configuration also reads the repository-root `.env` for frontend
configuration. Copy `.env.example` to `.env` only if needed, then set real values
locally. Production hosts should inject secrets through their environment
configuration; a `.env` file is not required there. Never commit a populated
`.env` file. The API start script's optional env-file flag requires Node.js
22.9 or later; the current project environment uses Node.js 24.

The ports are deliberately separate: `PORT=3001` is the API port and
`FRONTEND_PORT=5000` is the Vite development/preview port. The frontend proxies
`/api` to `http://127.0.0.1:3001` by default.

## Contact API proxy and rate limiting

`TRUST_PROXY_HOPS` controls which forwarded client address Express trusts.
The default is `0`, which disables proxy trust. Set it to `1` only when the API
is deployed behind exactly one explicitly trusted reverse proxy; do not expose
the API directly to clients while proxy trust is enabled. The API uses
`req.ip`, never an arbitrary forwarded header directly.

`POST /api/contact` uses the existing `website_settings` table as a shared
distributed rate-limit store. It stores per-IP event timestamps in a
settings row and uses a PostgreSQL advisory lock to serialize updates across
API instances. The first request for an IP snapshots recent
`contact_inquiries` rows as a baseline, preserving the prior window's count
without requiring a separate table or schema migration. The defaults allow 5
submissions per IP within 15 minutes. Override them with
`CONTACT_RATE_LIMIT_MAX` and `CONTACT_RATE_LIMIT_WINDOW_SECONDS`.

Rate-limit storage failures fail closed: the API returns a sanitized HTTP 503
response and does not accept the inquiry. A limit exceedance returns HTTP 429
with a `Retry-After` header. The public request cannot supply the IP value.

## Start the Applications

From the nested project root, copy `.env.example` to `.env` if local values are
needed. Do not overwrite an existing `.env`. Start each process in a separate
PowerShell terminal:

```powershell
corepack pnpm --filter @workspace/api-server run dev
corepack pnpm --filter @workspace/portfolio run dev
```

The API `dev` script builds the API and then starts it on `PORT` (3001 in the
example). Vite reads the root environment file and serves the frontend on
`FRONTEND_PORT` (5000 in the example). It proxies `/api` requests to the API.
Vite also reads `FRONTEND_PORT` and `BASE_PATH` when building or previewing the
portfolio.
For production, build the API and start it with:

```powershell
corepack pnpm --filter @workspace/api-server run build
corepack pnpm --filter @workspace/api-server run start
```

Production platforms should provide `PORT`, `DATABASE_URL`, and other required
settings through the process environment. The optional root `.env` file is
local convenience only; no migration is run by either startup command.

Connection string formats:

```text
# Local PostgreSQL (no TLS on a local development server)
postgresql://<user>:<password>@localhost:5432/<database>?sslmode=disable

# Neon PostgreSQL (use the connection string from the Neon console)
postgresql://<user>:<password>@<host>/<database>?sslmode=require
```

These are formats only; do not use the placeholders as credentials. Neon
connection strings generally include `sslmode=require`; retain the SSL settings
provided by Neon. The `pg` driver reads SSL mode from the URL. With the
installed driver, `sslmode=require` enables TLS with certificate verification,
but emits a warning that its semantics may change in a future major version.
Use `sslmode=verify-full` when supported by your provider to state hostname and
certificate verification explicitly. Do not add a separate `ssl` object that
overrides connection-string SSL settings. If a password contains reserved URL
characters, percent-encode it before using it in the URL.

`DATABASE_URL` is validated when the database package loads. It must use the
`postgres:` or `postgresql:` scheme, include a hostname and database name, and
use a supported `sslmode` if one is specified. Missing or invalid configuration
leaves the API available while the database health endpoint reports unavailable.
The pool has a bounded connection timeout, does not include URL values in logs,
and is closed when the API receives `SIGINT` or `SIGTERM`.

## Test Database Connectivity Safely

The database health probe runs only `SELECT 1`; it does not inspect or modify
tables. Configure `DATABASE_URL` in the API process environment using your
usual secret-safe local/deployment mechanism. Do not put a real URL in a
command-line argument, source file, or logs. Build and start the API, then
request:

```powershell
corepack pnpm --filter @workspace/api-server build
corepack pnpm --filter @workspace/api-server start
Invoke-RestMethod http://localhost:3001/api/health/database
```

`start` loads the root `.env` if present. A deployment can omit that file and
provide `DATABASE_URL` and `PORT` through its process environment. To run the
compiled API directly, first change to the API package directory so relative
media paths resolve consistently:

```powershell
Set-Location .\artifacts\api-server
node --env-file-if-exists=..\..\.env --enable-source-maps .\dist\index.mjs
```

The endpoint returns `{"status":"connected"}` with HTTP 200 on success and
`{"status":"disconnected"}` with HTTP 503 when configuration or connectivity
fails. The response and API logs do not include the connection string or
database error details. This is a real connection check only when the API
process has been configured with a real database URL; the automated tests use
mocked database probes and do not require PostgreSQL.

## Contact Form Storage

`POST /api/contact` validates submissions and stores them in
`contact_inquiries` before returning success. Email notifications are
best-effort and do not replace database persistence. Identical submissions are
treated as retries for two minutes; the database transaction serializes these
checks without adding a schema column.

The Vite development server listens on `FRONTEND_PORT` (5000 in the example)
and proxies `/api` to `http://127.0.0.1:3001` by default. Set
`API_PROXY_TARGET` if the local API listens elsewhere. When the
frontend and API are deployed on separate origins, set `VITE_API_URL` to the
API origin at frontend build time (for example, `https://api.example.com`);
leave off the `/api` path. Do not include credentials in this value.

The configured Neon database was checked read-only after the authorized
migration: `public.contact_inquiries` exists and the Drizzle migration ledger
contains both applied migrations. The real persistence path was exercised inside a
transaction that was deliberately rolled back. Separately, one synthetic
contact inquiry was committed after explicit authorization, verified by a
follow-up query, and intentionally left in the database; its ID is recorded in
`DATABASE_READINESS_REPORT.md`. No email notification was sent. Automated route
tests still use mocks and do not require a live database. Do not reapply the
migration to this database.

Run the database configuration/probe tests and API health route tests without a
database:

```powershell
corepack pnpm --filter @workspace/db run test
corepack pnpm --filter @workspace/api-server run test
```

## Phase 4 Content Management

The Phase 4 content implementation reuses the existing `projects`,
`project_gallery_images`, `services`, and `media_assets` tables and adds the
`skills` table. Its additive migration is
`lib/db/drizzle/0001_bumpy_morlocks.sql`; it creates `skills` and adds
`projects.short_description` and `services.features`. After explicit
authorization, this migration was applied to the configured Neon database and
verified read-only. The baseline `0000_tough_hellcat.sql` is also applied. Do not
reapply either migration to that database.

The migration is applied, but live Projects/Services/Skills CRUD and image
upload have not been verified against PostgreSQL. Passing mocked tests does not
establish live CRUD or upload behavior.

Protected admin endpoints (existing admin session required):

- `GET|POST /api/admin/projects`
- `GET|PATCH|DELETE /api/admin/projects/:id`
- `GET|POST /api/admin/services`
- `GET|PATCH|DELETE /api/admin/services/:id`
- `GET|POST /api/admin/skills`
- `GET|PATCH|DELETE /api/admin/skills/:id`
- `POST /api/admin/media` for PNG, JPEG, or WebP uploads (maximum 5 MB)
- `GET /api/admin/media/:id` for authenticated media previews

Public read-only endpoints:

- `GET /api/content/projects` returns published projects only.
- `GET /api/content/services` returns active services only.
- `GET /api/content/skills` returns active skills only.
- `GET /api/media/:id` serves an image only while it is referenced by published
  project content or an active skill.

Image bytes use local filesystem storage; the database stores a generated
object key and metadata, not the image itself. `MEDIA_UPLOAD_DIRECTORY` may be
absolute or relative in development. Relative paths resolve from the API
process working directory. The package scripts run from
`artifacts/api-server`, so the example value `uploads` resolves to
`artifacts/api-server/uploads`. Run the compiled API from that same directory
when using a relative path.

When `NODE_ENV=production`, media reads and writes require
`MEDIA_UPLOAD_DIRECTORY` to be an absolute path. Configure it to a persistent
volume mount provided by the hosting platform. An absolute path alone does not
make storage durable: API restarts preserve files only while the same directory
and filesystem remain intact, and redeployments preserve them only if the
hosting provider's persistent volume is configured and mounted at that path.
Neither a production host nor a persistent volume has been verified here.

Local filesystem storage is the only implemented provider. The
`MEDIA_STORAGE_PROVIDER=cloudinary` setting and Cloudinary credentials in the
example environment are not wired to an adapter; adding a cloud provider
requires separate approval.

Admin CRUD, validation, authentication, public filtering, and image-signature
checks have mocked/API-level coverage. These tests do not connect to PostgreSQL
and do not prove live CRUD or upload behavior, even though the migration is
applied.

## Install Dependencies

From the repository root:

```powershell
corepack pnpm install --ignore-scripts
```

Use normal `pnpm install` on environments where the repository lifecycle scripts are supported.

## Generate a Migration

After changing `lib/db/src/schema/index.ts`:

```powershell
corepack pnpm --filter @workspace/db generate
```

This creates SQL migration files under `lib/db/drizzle/`. Migration generation does not require a live database.

## Apply Migrations

Only run this after reviewing the generated SQL and confirming that `DATABASE_URL` points to the intended PostgreSQL database:

```powershell
corepack pnpm --filter @workspace/db migrate
```

The migration command is intentionally not run by the repository setup scripts.

## Review and Safety

Before applying migrations:

1. Verify the target database and schema.
2. Review every generated SQL file.
3. Back up any existing production database.
4. Confirm foreign-key and data-loss effects.
5. Run migrations in a staging environment first.

Do not use `push-force` against existing or production data.

## Scripts

- `generate` — generate reviewed SQL migrations from the Drizzle schema.
- `migrate` — apply generated migrations to the configured database.
- `push` — developer-only schema synchronization.
- `push-force` — destructive developer-only operation; do not use on existing data.

## Deployment Targets

The intended architecture is:

- PostgreSQL: Neon
- Backend: Render
- Frontend: Cloudflare Pages
- Media: Cloudinary
- Email: Brevo or Gmail SMTP/App Password

The domain `rahulwebdesigner.online` will require DNS and hosting configuration only after hosting is purchased and deployment is explicitly approved.
