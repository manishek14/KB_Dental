import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { smsConfig, smtpConfig, smsReady, smtpReady } from "@/lib/admin/messaging";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/messaging/status — ADMIN ROLE REQUIRED.
 *
 * Owner round §13 — channel readiness for the messaging center UI. NO
 * secret ever crosses this boundary: only booleans, the configured From
 * address (already public in the footer) and the sms.ir send-line digits
 * (a routing number, not a credential). The email button stays disabled
 * until SMTP is wired; the SMS button until both the sms.ir key and the
 * bulk line are present. Nothing is simulated.
 */
export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const smtp = smtpConfig();
  const sms = smsConfig();

  return NextResponse.json({
    ok: true,
    data: {
      smtpReady: smtpReady(),
      smtpFrom: smtpReady() ? smtp.from : null,
      smsReady: smsReady(),
      // Present = the UI can explain WHAT is missing without leaking values.
      smsApiKeyPresent: Boolean(sms.apiKey),
      smsSendLinePresent: Boolean(sms.sendLine),
      // The local in-app channel is always available.
      notifyReady: true,
    },
  });
}
