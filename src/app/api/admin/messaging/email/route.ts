import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import {
  MessagingChannelError,
  resolveRecipients,
  sendEmails,
} from "@/lib/admin/messaging";

export const dynamic = "force-dynamic";

const sendSchema = z
  .object({
    userIds: z.array(z.string().min(1)).min(1).max(500),
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(20_000),
    bodyIsHtml: z.boolean().default(false),
  })
  .strict();

/**
 * POST /api/admin/messaging/email — ADMIN ROLE REQUIRED.
 *
 * Owner round §13 — the email channel. Recipients resolve SERVER-SIDE from
 * posted Orchard user ids (the client never submits addresses), only
 * accounts WITH an email address receive the message, and the send rides
 * nodemailer with the SMTP_* env slots. Until the owner pastes real SMTP
 * credentials the route refuses with SMTP_NOT_CONFIGURED (503) — the send
 * is NEVER simulated. The Google-sender best-practices checklist modal
 * (client-side, Persian) must be acknowledged before this route is even
 * called.
 */
export async function POST(request: NextRequest) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const parsed = sendSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "MESSAGING_VALIDATION_FAILED" },
      { status: 400 },
    );
  }

  const recipients = await resolveRecipients(parsed.data.userIds);
  const withEmail = recipients
    .filter((r) => r.email)
    .map((r) => ({ email: r.email!, name: r.userName }));

  if (withEmail.length === 0) {
    return NextResponse.json(
      { ok: false, error: "MESSAGING_NO_EMAIL_RECIPIENTS" },
      { status: 400 },
    );
  }

  try {
    const result = await sendEmails(
      withEmail,
      parsed.data.subject,
      parsed.data.body,
      parsed.data.bodyIsHtml,
    );
    return NextResponse.json({
      ok: true,
      data: {
        sentCount: result.sent.length,
        failedCount: result.failed.length,
        failed: result.failed.slice(0, 10),
      },
    });
  } catch (error) {
    if (error instanceof MessagingChannelError) {
      return NextResponse.json(
        { ok: false, error: error.code },
        { status: 503 },
      );
    }
    console.error("[admin/messaging/email]", error);
    return NextResponse.json(
      { ok: false, error: "MESSAGING_SEND_FAILED" },
      { status: 502 },
    );
  }
}
