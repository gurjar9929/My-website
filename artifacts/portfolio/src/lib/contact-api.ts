export type ContactSubmission = {
  fullName: string;
  email: string;
  phone: string;
  company?: string;
  service: string;
  message: string;
  honeypot: string;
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

export async function submitContactForm(
  submission: ContactSubmission,
  apiBaseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const baseUrl = apiBaseUrl.replace(/\/+$/, "");
  let response: Response;

  try {
    response = await fetcher(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submission),
    });
  } catch {
    throw new Error(
      "Unable to reach the contact service. Please check your connection and try again.",
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      getErrorMessage(body) ?? "Unable to send your message. Please try again.",
    );
  }
}
