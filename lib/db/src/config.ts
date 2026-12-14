export type DatabaseConfigurationErrorCode = "missing" | "invalid";

export class DatabaseConfigurationError extends Error {
  readonly code: DatabaseConfigurationErrorCode;

  constructor(code: DatabaseConfigurationErrorCode) {
    super(
      code === "missing"
        ? "DATABASE_URL is not configured"
        : "DATABASE_URL is invalid",
    );
    this.name = "DatabaseConfigurationError";
    this.code = code;
  }
}

const supportedSslModes = new Set([
  "disable",
  "prefer",
  "require",
  "verify-ca",
  "verify-full",
  "no-verify",
]);

export function validateDatabaseUrl(
  value: string | undefined,
): asserts value is string {
  if (!value?.trim()) {
    throw new DatabaseConfigurationError("missing");
  }

  if (value !== value.trim()) {
    throw new DatabaseConfigurationError("invalid");
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new DatabaseConfigurationError("invalid");
  }

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    !url.pathname ||
    url.pathname === "/" ||
    (url.searchParams.has("sslmode") &&
      !supportedSslModes.has(url.searchParams.get("sslmode") ?? ""))
  ) {
    throw new DatabaseConfigurationError("invalid");
  }

  try {
    decodeURIComponent(url.username);
    decodeURIComponent(url.password);
    decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new DatabaseConfigurationError("invalid");
  }
}
