export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: "admin";
};

export type LoginFormErrors = {
  email?: string;
  password?: string;
};

function getErrorMessage(body: unknown): string | undefined {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return undefined;
}

function getAdminUser(body: unknown): AdminUser | null {
  if (
    typeof body !== "object" ||
    body === null ||
    !("user" in body) ||
    typeof body.user !== "object" ||
    body.user === null
  ) {
    return null;
  }

  const user = body.user;
  if (
    !("id" in user) ||
    typeof user.id !== "string" ||
    !("name" in user) ||
    typeof user.name !== "string" ||
    !("email" in user) ||
    typeof user.email !== "string" ||
    !("role" in user) ||
    user.role !== "admin"
  ) {
    return null;
  }
  return { id: user.id, name: user.name, email: user.email, role: "admin" };
}

function getApiUrl(apiBaseUrl: string, route: string): string {
  return `${apiBaseUrl.replace(/\/+$/, "")}/api/admin/auth/${route}`;
}

export function validateAdminLoginForm(
  email: string,
  password: string,
): LoginFormErrors {
  const errors: LoginFormErrors = {};
  const trimmedEmail = email.trim();
  if (
    trimmedEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
  ) {
    errors.email = "Enter a valid email address.";
  }
  if (!password) {
    errors.password = "Enter your password.";
  } else if (password.length > 256) {
    errors.password = "Password is too long.";
  }
  return errors;
}

export async function restoreAdminSession(
  apiBaseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<AdminUser | null> {
  let response: Response;
  try {
    response = await fetcher(getApiUrl(apiBaseUrl, "me"), {
      method: "GET",
      credentials: "include",
    });
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  if (response.status === 401) {
    return null;
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      getErrorMessage(body) ?? "Unable to verify your admin session.",
    );
  }

  const user = getAdminUser(body);
  if (!user) {
    throw new Error("The admin service returned an invalid session response.");
  }
  return user;
}

export async function loginAdmin(
  email: string,
  password: string,
  apiBaseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<AdminUser> {
  let response: Response;
  try {
    response = await fetcher(getApiUrl(apiBaseUrl, "login"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(body) ?? "Unable to sign in. Please retry.");
  }

  const user = getAdminUser(body);
  if (!user) {
    throw new Error("The admin service returned an invalid login response.");
  }
  return user;
}

export async function logoutAdmin(
  apiBaseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  let response: Response;
  try {
    response = await fetcher(getApiUrl(apiBaseUrl, "logout"), {
      method: "POST",
      credentials: "include",
    });
  } catch {
    throw new Error("Unable to reach the admin service. Check your connection.");
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(getErrorMessage(body) ?? "Unable to sign out. Please retry.");
  }
}
