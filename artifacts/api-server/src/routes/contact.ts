import { createHash } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import nodemailer from "nodemailer";
import {
  contactInquiries,
  insertContactInquirySchema,
  requireDb,
} from "@workspace/db";
import { z } from "zod";

const contactRequestSchema = insertContactInquirySchema.extend({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((email) => email.toLowerCase()),
  honeypot: z.string().max(0).optional(),
});

type ContactInput = z.infer<typeof insertContactInquirySchema>;
type PersistResult = "created" | "duplicate";
type ContactTransaction = Parameters<
  Parameters<ReturnType<typeof requireDb>["transaction"]>[0]
>[0];
type TransactionRunner = <T>(
  operation: (transaction: ContactTransaction) => Promise<T>,
) => Promise<T>;
type ContactDependencies = {
  persistInquiry: (input: ContactInput) => Promise<PersistResult>;
  sendNotifications: (input: ContactInput) => Promise<void>;
};

const duplicateWindowMs = 2 * 60 * 1000;

export async function persistContactInquiry(
  input: ContactInput,
  runTransaction: TransactionRunner = (operation) =>
    requireDb().transaction(operation),
): Promise<PersistResult> {
  const company = input.company?.trim() || null;
  const lockHash = createHash("sha256")
    .update(
      JSON.stringify([
        input.fullName,
        input.email,
        input.phone,
        company,
        input.service,
        input.message,
      ]),
    )
    .digest();
  const lockKeys = [lockHash.readInt32BE(0), lockHash.readInt32BE(4)] as const;

  return runTransaction(async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(${lockKeys[0]}, ${lockKeys[1]})`,
    );

    const duplicate = await transaction
      .select({ id: contactInquiries.id })
      .from(contactInquiries)
      .where(
        and(
          eq(contactInquiries.fullName, input.fullName),
          eq(contactInquiries.email, input.email),
          eq(contactInquiries.phone, input.phone),
          company
            ? eq(contactInquiries.company, company)
            : isNull(contactInquiries.company),
          eq(contactInquiries.service, input.service),
          eq(contactInquiries.message, input.message),
          gt(
            contactInquiries.createdAt,
            new Date(Date.now() - duplicateWindowMs),
          ),
        ),
      )
      .limit(1);

    if (duplicate.length > 0) {
      return "duplicate";
    }

    await transaction.insert(contactInquiries).values({
      ...input,
      company,
    });

    return "created";
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

async function sendContactNotifications(input: ContactInput): Promise<void> {
  const gmailUser = process.env["GMAIL_USER"] ?? "gurjarrahul2345@gmail.com";
  const gmailPass = process.env["GMAIL_APP_PASSWORD"];

  if (!gmailPass) {
    return;
  }

  const safeName = escapeHtml(input.fullName);
  const safeEmail = escapeHtml(input.email);
  const safePhone = escapeHtml(input.phone);
  const safeCompany = input.company ? escapeHtml(input.company) : "";
  const safeService = escapeHtml(input.service);
  const safeMessage = escapeHtml(input.message).replace(/\r\n?|\n/g, "<br>");
  const subjectName = input.fullName.replace(/[\r\n]+/g, " ").trim();
  const subjectService = input.service.replace(/[\r\n]+/g, " ").trim();
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  const toOwnerHtml = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #09090F; color: #F2F2F2; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1A1A26 0%, #09090F 100%); padding: 32px; border-bottom: 1px solid rgba(255,255,255,0.1);">
        <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #F2F2F2;">New Project Inquiry 🚀</h1>
        <p style="margin: 8px 0 0; color: #9ca3af;">From your portfolio contact form</p>
      </div>
      <div style="padding: 32px;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: #9ca3af; width: 140px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Name</td><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); font-weight: 600;">${safeName}</td></tr>
          <tr><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Email</td><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08);"><a href="mailto:${safeEmail}" style="color: #3D75F0;">${safeEmail}</a></td></tr>
          <tr><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Phone</td><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08);">${safePhone}</td></tr>
          ${safeCompany ? `<tr><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Company</td><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08);">${safeCompany}</td></tr>` : ""}
          <tr><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Service</td><td style="padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.08);"><span style="background: rgba(61,117,240,0.15); color: #3D75F0; padding: 4px 12px; border-radius: 20px; font-size: 13px; font-weight: 600;">${safeService}</span></td></tr>
          <tr><td style="padding: 12px 0; color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; vertical-align: top;">Message</td><td style="padding: 12px 0; line-height: 1.6;">${safeMessage}</td></tr>
        </table>
        <div style="margin-top: 24px; padding: 16px; background: rgba(61,117,240,0.08); border: 1px solid rgba(61,117,240,0.2); border-radius: 8px;">
          <p style="margin: 0; font-size: 13px; color: #9ca3af;">Reply directly to this email to respond to <strong style="color: #F2F2F2;">${safeName}</strong></p>
        </div>
      </div>
    </div>
  `;
  const autoReplyHtml = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #09090F; color: #F2F2F2; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1a5ce6 0%, #3D75F0 100%); padding: 40px 32px; text-align: center;">
        <div style="width: 60px; height: 60px; background: rgba(255,255,255,0.15); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 16px;">
          <span style="font-size: 28px;">✉️</span>
        </div>
        <h1 style="margin: 0; font-size: 28px; font-weight: 800; color: #fff; letter-spacing: -0.02em;">Thank You, ${safeName}!</h1>
        <p style="margin: 12px 0 0; color: rgba(255,255,255,0.8); font-size: 16px;">Your message has been received</p>
      </div>
      <div style="padding: 40px 32px;">
        <p style="font-size: 16px; line-height: 1.7; color: #d1d5db; margin: 0 0 24px;">Thanks for reaching out! I've received your inquiry about <strong style="color: #F2F2F2;">${safeService}</strong> and I'll get back to you within <strong style="color: #3D75F0;">24–48 hours</strong>.</p>
        <p style="font-size: 16px; line-height: 1.7; color: #d1d5db; margin: 0 0 32px;">While you wait, feel free to connect with me directly:</p>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <a href="mailto:gurjarrahul2345@gmail.com" style="display: flex; align-items: center; gap: 12px; padding: 16px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; text-decoration: none; color: #F2F2F2;">
            <span style="font-size: 20px;">📧</span>
            <div><div style="font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 2px;">Email</div><div style="font-weight: 600;">gurjarrahul2345@gmail.com</div></div>
          </a>
          <a href="tel:+919929886660" style="display: flex; align-items: center; gap: 12px; padding: 16px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; text-decoration: none; color: #F2F2F2;">
            <span style="font-size: 20px;">📱</span>
            <div><div style="font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 2px;">Phone / WhatsApp</div><div style="font-weight: 600;">+91 99298 86660</div></div>
          </a>
        </div>
        <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); text-align: center;">
          <p style="margin: 0; font-size: 14px; color: #6b7280;">Rahul Gurjar · Website Designer &amp; Frontend Developer</p>
          <p style="margin: 4px 0 0; font-size: 13px; color: #6b7280;">Jaipur, Rajasthan, India · Available Worldwide</p>
        </div>
      </div>
    </div>
  `;

  await Promise.all([
    transporter.sendMail({
      from: `"Portfolio Contact" <${gmailUser}>`,
      to: gmailUser,
      replyTo: input.email,
      subject: `New Project Inquiry from ${subjectName} — ${subjectService}`,
      html: toOwnerHtml,
    }),
    transporter.sendMail({
      from: `"Rahul Gurjar" <${gmailUser}>`,
      to: input.email,
      subject: "Thanks for reaching out — I'll be in touch soon!",
      html: autoReplyHtml,
    }),
  ]);
}

export function createContactRouter(
  dependencies: Partial<ContactDependencies> = {},
): IRouter {
  const persistInquiry =
    dependencies.persistInquiry ?? persistContactInquiry;
  const notify =
    dependencies.sendNotifications ?? sendContactNotifications;
  const router: IRouter = Router();

  router.post("/contact", async (req, res) => {
    const result = contactRequestSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        error: "Please check the form fields.",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    const { honeypot: _honeypot, ...submission } = result.data;
    let persistResult: PersistResult;

    try {
      persistResult = await persistInquiry(submission);
    } catch (error) {
      req.log.error(
        {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Failed to save contact inquiry",
      );
      res.status(503).json({
        error: "Unable to save your message right now.",
      });
      return;
    }

    if (persistResult === "duplicate") {
      res.status(200).json({
        success: true,
        duplicate: true,
        message: "Your inquiry has already been received.",
      });
      return;
    }

    try {
      await notify(submission);
    } catch (error) {
      req.log.error(
        {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Contact inquiry was saved but notification delivery failed",
      );
    }

    res.status(201).json({
      success: true,
      message: "Your inquiry has been received.",
    });
  });

  return router;
}

export default createContactRouter();
