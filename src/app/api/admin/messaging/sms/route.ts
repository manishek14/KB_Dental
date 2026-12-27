import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import {
  MessagingChannelError,
  resolveRecipients,
  sendSmsBulk,
} from "@/lib/admin/messaging";
import { normalizePhone } from "@/lib/auth/phone";

export const dynamic = "force-dynamic";

const sendSchema = z
  .object({
    userIds: z.array(z.string().min(1)).min(1).max(500),
    bodyText: z.string().trim().min(1).max(600),
  })
  .strict();

/**
 * POST /api/admin/messaging/sms — ADMIN ROLE REQUIRED.
 *
 * Owner round §13 — the SMS channel. Recipients resolve SERVER-SIDE from
 * posted Orchard user ids; only accounts WITH a mobile number receive the
 * message (normalized to 09xxxxxxxxx). The send rides sms.ir's documented
 * v1/send/bulk endpoint using the clinic's EXISTING sms.ir API key plus the
 * SMSIR_SEND_LINE env slot (a bulk send needs a خط ارسال — the OTP verify
 * template cannot carry arbitrary text). A missing key or line refuses
 * LOUDLY (503, mapped to a clear Persian message); the send is NEVER
 * simulated. The client shows the sms.ir compliance popup before sending.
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
  const phones = recipients
    .map((r) => (r.phoneNumber ? normalizePhone(r.phoneNumber) : null))
    .filter((p): p is string => Boolean(p));

  if (phones.length === 0) {
    return NextResponse.json(
      { ok: false, error: "MESSAGING_NO_SMS_RECIPIENTS" },
      { status: 400 },
    );
  }

  try {
    const result = await sendSmsBulk(phones, parsed.data.bodyText);
    return NextResponse.json({
      ok: true,
      data: {
        sentCount: result.sent.length,
        failedCount: result.failed.length,
      },
    });
  } catch (error) {
    if (error instanceof MessagingChannelError) {
      return NextResponse.json(
        { ok: false, error: error.code },
        { status: 503 },
      );
    }
    console.error("[admin/messaging/sms]", error);
    return NextResponse.json(
      { ok: false, error: "MESSAGING_SEND_FAILED" },
      { status: 502 },
    );
  }
}
