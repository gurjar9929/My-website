import assert from "node:assert/strict";
import test from "node:test";
import { submitContactForm, type ContactSubmission } from "../src/lib/contact-api.ts";

const submission: ContactSubmission = {
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "+1 555 123 4567",
  company: "",
  service: "Portfolio Website",
  message: "I would like to discuss a new project.",
  honeypot: "",
};

test("posts the contact form to the configured API origin", async () => {
  let requestedUrl = "";
  let requestedInit: RequestInit | undefined;

  await submitContactForm(
    submission,
    "https://api.example.test/",
    async (input, init) => {
      requestedUrl = String(input);
      requestedInit = init;
      return new Response(JSON.stringify({ success: true }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    },
  );

  assert.equal(requestedUrl, "https://api.example.test/api/contact");
  assert.equal(requestedInit?.method, "POST");
  assert.deepEqual(JSON.parse(String(requestedInit?.body)), submission);
});

test("surfaces sanitized API errors for the form feedback", async () => {
  await assert.rejects(
    submitContactForm(
      submission,
      "",
      async () =>
        new Response(
          JSON.stringify({ error: "Unable to save your message right now." }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
    ),
    /Unable to save your message right now/,
  );
});

test("reports a useful error when the API cannot be reached", async () => {
  await assert.rejects(
    submitContactForm(submission, "", async () => {
      throw new TypeError("network detail");
    }),
    /Unable to reach the contact service/,
  );
});
