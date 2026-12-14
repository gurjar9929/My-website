# Admin Authentication Setup

## Current phase status

The backend authentication foundation, Admin Panel frontend, protected content
management APIs, and public content integration are implemented.

Authentication endpoints:

- `POST /api/admin/auth/login`
- `GET /api/admin/auth/me`
- `POST /api/admin/auth/logout`
- `POST /api/admin/auth/password`

The API uses the existing `admin_users` and `admin_sessions` tables. Login
accepts only active users with the existing `admin` role; the existing `editor`
role does not grant Super Admin access.

## Bootstrap the first Super Admin

There is no public registration or default account. The bootstrap command
requires `DATABASE_URL`, `ADMIN_BOOTSTRAP_NAME`, `ADMIN_BOOTSTRAP_EMAIL`, and
`ADMIN_BOOTSTRAP_PASSWORD` in the process environment. It creates one admin
only when no admin-role user exists and refuses to run again after creation.
The password is scrypt-hashed; credentials are not printed.

On Windows PowerShell, supply the database URL through the normal secret-safe
environment mechanism used by the deployment or local environment. Enter the
bootstrap password without echoing it:

```powershell
$env:ADMIN_BOOTSTRAP_NAME = Read-Host "Super Admin name"
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host "Super Admin email"
$securePassword = Read-Host "Super Admin password (12+ characters)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:ADMIN_BOOTSTRAP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  corepack pnpm --filter @workspace/api-server run admin:bootstrap
}
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
  Remove-Item Env:\ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:\ADMIN_BOOTSTRAP_NAME -ErrorAction SilentlyContinue
  Remove-Item Env:\ADMIN_BOOTSTRAP_EMAIL -ErrorAction SilentlyContinue
}
```

Do not put credentials in command-line arguments, tracked files, or logs. The
bootstrap command inserts a database record, so review the target database
before running it. The first Super Admin account already exists; do not use
bootstrap to recover its password.

## Recover the existing Super Admin password

Use the local-only reset command for the verified Super Admin account ID
`3477d58f-ad93-4098-8187-5fc32bc818fe`. It does not create an account or expose
a public reset endpoint. The command verifies that this exact account exists,
has the `admin` role, and is active. It asks for the new password twice using
hidden terminal input, requires at least 20 characters, and requires you to
type `RESET` before it writes anything.

After confirmation, one database transaction updates only that account's
password hash using the existing scrypt helper and revokes its unrevoked
sessions. If the operation fails, the transaction rolls back. The password,
hash, database URL, and session tokens are not printed.

The script resolves the repository-root `.env` from its own file location, not
from the current working directory used by pnpm. Existing process environment
variables take precedence. If neither source provides `DATABASE_URL`, the
script stops before importing the database client or prompting for a password.
It does not modify `.env`.

Run this in PowerShell from the project root:

```powershell
Set-Location 'D:\My Website\Hello-There\Hello-There'
corepack pnpm --filter @workspace/api-server run admin:reset-password
```

Enter the new password only at the hidden prompts, and type the exact
confirmation word when prompted. Do not put either password in the command,
PowerShell history, an environment variable, or a file. The command must be
run from an interactive terminal.

## Session controls

- Session identifiers are random opaque tokens. Only SHA-256 token hashes are
  stored in PostgreSQL.
- Cookies are `HttpOnly`, use the configured SameSite policy, and are `Secure`
  in production. The default lifetime is eight hours.
- Set `ALLOWED_ORIGINS` to the exact frontend origins; state-changing
  authentication requests reject unlisted or missing browser origins.
- For a frontend hosted on a different site, set
  `SESSION_COOKIE_SAME_SITE=none` and serve the API over HTTPS.
- Login attempts are limited to five failures per IP observed by Express per
  15-minute window in each API process. Verify proxy IP handling in deployment;
  a multi-instance deployment should use a shared rate-limit store before
  scaling out.

The bootstrap command and API do not load `.env` files themselves; the
environment must be supplied by the process manager or secret-safe shell
setup. The password-recovery script resolves and loads the repository-root
`.env` relative to its own file location, without printing its values.
