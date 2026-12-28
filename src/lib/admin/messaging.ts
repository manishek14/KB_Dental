/**
 * Admin messaging center engine (owner round §13 — «ارسال پیام»:
 * ایمیل | پیامک | اعلان).
 *
 * SERVER-ONLY. Three channels, one recipient source (the REAL Orchard
 * accounts from the ManageClinic-guarded linkable-users proxy — phone + email
 * per account):
 *
 *   EMAIL — SMTP transport via nodemailer. Configuration comes EXCLUSIVELY
 *     from the SMTP_* env slots (dashboard env or the gitignored sms.env via
 *     start.sh's allow-list): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS,
 *     SMTP_FROM. NO secrets are invented — until the owner pastes real
 *     values, smtpReady() answers false and the send route refuses with a
 *     LOUD SMTP_NOT_CONFIGURED (the UI disables the send button). Nothing is
 *     ever simulated.
 *
 *   SMS — sms.ir (the clinic's existing provider; the same Banafsheh__Sms__
 *     ApiKey the OTP sender uses, from sms.env). Marketing/informational
 *     bulk sends ride sms.ir's documented v1/send/bulk endpoint, which
 *     additionally requires a LINE NUMBER (خط ارسال خدماتی) that the owner
 *     must provide as SMSIR_SEND_LINE — a distinct env slot by design: the
 *     OTP template id (314002) is a VERIFY template and cannot carry
 *     arbitrary text. Missing key or line = LOUD refusal, never a fake send.
 *
 *   NOTIFY — in-app panel notifications: a PanelMessage row addressed to
 *     each selected account's PanelPatient (owner-or-create with the same
 *     ownership contract as /api/panel: orchardUserId binding). Always
 *     available — it is the local store.
 *
 * Every sender resolves recipients SERVER-SIDE from posted userIds (the
 * client can never inject arbitrary addresses/phones).
 */
import nodemailer from "nodemailer";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { panelMessage, panelPatient } from "@/db/schema";
import { normalizePhone } from "@/lib/auth/phone";
import { getOrchardLinkableUsers } from "@/lib/orchard";

export interface MessagingRecipient {
  userId: string;
  userName: string;
  email: string | null;
  phoneNumber: string | null;
}

/** Resolve posted userIds into REAL Orchard accounts (admin-guarded source). */
export async function resolveRecipients(
  userIds: string[],
): Promise<MessagingRecipient[]> {
  const users = await getOrchardLinkableUsers();
  const wanted = new Set(userIds);
  return users
    .filter((u) => wanted.has(u.userId))
    .map((u) => ({
      userId: u.userId,
      userName: u.userName,
      email: u.email,
      phoneNumber: u.phoneNumber ?? null,
    }));
}

// ─── Channel readiness (no secret ever crosses the API boundary) ───────────

export function smtpConfig() {
  return {
    host: process.env.SMTP_HOST?.trim() ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER?.trim() ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.SMTP_FROM?.trim() ?? "",
  };
}

export function smtpReady(): boolean {
  const cfg = smtpConfig();
  return Boolean(cfg.host && cfg.from);
}

export function smsConfig() {
  return {
    apiKey: process.env.Banafsheh__Sms__ApiKey?.trim() ?? "",
    sendLine: process.env.SMSIR_SEND_LINE?.trim() ?? "",
  };
}

/** SMS is sendable only with BOTH the API key and the bulk line number. */
export function smsReady(): boolean {
  const cfg = smsConfig();
  return Boolean(cfg.apiKey && cfg.sendLine);
}

// ─── Email (SMTP via nodemailer) ────────────────────────────────────────────

export interface EmailSendResult {
  sent: string[];
  failed: { to: string; error: string }[];
}

export async function sendEmails(
  recipients: { email: string; name: string }[],
  subject: string,
  body: string,
  bodyIsHtml: boolean,
): Promise<EmailSendResult> {
  const cfg = smtpConfig();
  if (!smtpReady()) {
    throw new MessagingChannelError(
      "SMTP_NOT_CONFIGURED",
      "SMTP is not configured (SMTP_HOST/SMTP_FROM missing).",
    );
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });

  const sent: string[] = [];
  const failed: { to: string; error: string }[] = [];
  for (const recipient of recipients) {
    try {
      await transporter.sendMail({
        from: cfg.from,
        to: recipient.email,
        subject,
        ...(bodyIsHtml
          ? { html: body, text: body.replace(/<[^>]*>/g, " ") }
          : { text: body }),
      });
      sent.push(recipient.email);
    } catch (error) {
      failed.push({
        to: recipient.email,
        error: error instanceof Error ? error.message : "SEND_FAILED",
      });
    }
  }
  return { sent, failed };
}

// ─── SMS (sms.ir v1/send/bulk) ──────────────────────────────────────────────

export class MessagingChannelError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "MessagingChannelError";
  }
}

export interface SmsSendResult {
  sent: string[];
  failed: { to: string; error: string }[];
}

/**
 * sms.ir documented bulk endpoint: POST /v1/send/bulk
 * { lineNumber, messageText, mobiles: ["09..."] } with the x-api-key header.
 * Responses: 200 { status, data [...messageIds] } — non-2xx is a failure.
 */
export async function sendSmsBulk(
  phones: string[],
  messageText: string,
): Promise<SmsSendResult> {
  const cfg = smsConfig();
  if (!cfg.apiKey) {
    throw new MessagingChannelError(
      "SMS_API_KEY_MISSING",
      "sms.ir ApiKey missing (Banafsheh__Sms__ApiKey).",
    );
  }
  if (!cfg.sendLine) {
    throw new MessagingChannelError(
      "SMS_SEND_LINE_MISSING",
      "SMS bulk line missing (SMSIR_SEND_LINE).",
    );
  }

  const response = await fetch("https://api.sms.ir/v1/send/bulk", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
    },
    body: JSON.stringify({
      lineNumber: cfg.sendLine,
      messageText,
      mobiles: phones,
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    // Never include the API key or the raw body — only the status + code.
    let code = "SMS_SEND_FAILED";
    try {
      const json = (await response.json()) as { status?: number };
      if (typeof json.status === "number") code = `SMS_IR_${json.status}`;
    } catch {
      // non-JSON error body — keep the generic code
    }
    throw new MessagingChannelError(code, `sms.ir answered ${response.status}.`);
  }

  // sms.ir accepts the batch as a whole; per-phone delivery reports arrive on
  // their panel. All submitted phones count as SENT from our side.
  return { sent: phones, failed: [] };
}

// ─── In-app notifications (PanelMessage) ─────────────────────────────────────

export interface NotifyResult {
  delivered: number;
  failed: { userId: string; reason: string }[];
}

/**
 * Owner round §1 — recipient resolution is now HONEST about misses: the
 * caller learns which posted ids matched NO Orchard account instead of the
 * mismatch disappearing into "skipped".
 */
export async function resolveRecipientsDetailed(
  userIds: string[],
): Promise<{ recipients: MessagingRecipient[]; unresolved: string[] }> {
  const users = await getOrchardLinkableUsers();
  const wanted = new Set(userIds);
  const recipients = users
    .filter((u) => wanted.has(u.userId))
    .map((u) => ({
      userId: u.userId,
      userName: u.userName,
      email: u.email,
      phoneNumber: u.phoneNumber ?? null,
    }));
  const resolved = new Set(recipients.map((r) => r.userId));
  const unresolved = userIds.filter((id) => !resolved.has(id));
  return { recipients, unresolved };
}

/**
 * One PanelMessage per selected account, using the SAME ownership contract
 * as the patient panel (/api/panel resolveOrCreateOwner): a patient row is
 * found by orchardUserId or created fresh and bound to that account id, so
 * the notification is visible ONLY to that account's panel ( Messages tab).
 */
export async function sendNotifications(
  recipients: MessagingRecipient[],
  subject: string,
  body: string,
): Promise<NotifyResult> {
  let delivered = 0;
  const failed: { userId: string; reason: string }[] = [];

  for (const recipient of recipients) {
    try {
      let patient = await db
        .select()
        .from(panelPatient)
        .where(eq(panelPatient.orchardUserId, recipient.userId))
        .get();
      if (!patient) {
        const [created] = await db
          .insert(panelPatient)
          .values({
            fullName: recipient.userName || recipient.userId,
            phone: recipient.phoneNumber
              ? (normalizePhone(recipient.phoneNumber) ?? recipient.phoneNumber)
              : "",
            email: recipient.email ?? "",
            nationalId: "",
            birthDate: "",
            orchardUserId: recipient.userId,
          })
          .returning()
          .all();
        patient = created;
      }
      await db.insert(panelMessage).values({
        patientId: patient.id,
        subject,
        body,
        sender: "کلینیک بنفشه",
      });
      delivered++;
    } catch (error) {
      // Owner round §1 — a DB/match failure is NEVER silently swallowed:
      // it becomes a per-recipient entry with a machine reason. Server logs
      // carry the userId + error class only (libsql error messages can echo
      // INSERT params — patient PII stays out of the logs).
      console.error("[notify] delivery failed", {
        userId: recipient.userId,
        code:
          (error as { cause?: { code?: string } })?.cause?.code ??
          (error as { code?: string })?.code ??
          "UNKNOWN",
      });
      failed.push({ userId: recipient.userId, reason: "DB_ERROR" });
    }
  }
  return { delivered, failed };
}
