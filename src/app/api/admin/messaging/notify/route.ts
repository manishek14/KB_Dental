import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { resolveRecipients, sendNotifications } from "@/lib/admin/messaging";

export const dynamic = "force-dynamic";

const sendSchema = z
  .object({
    userIds: z.array(z.string().min(1)).min(1).max(500),
    subject: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

/**
 * POST /api/admin/messaging/notify — ADMIN ROLE REQUIRED.
 *
 * Owner round §13 — the in-app notification channel. One PanelMessage per
 * selected account (owner-or-create on PanelPatient with the SAME
 * orchardUserId ownership contract as /api/panel), delivered into the
 * patient panel's Messages tab. This is the local store — always available,
 * no external provider, no legal popup needed.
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
  if (recipients.length === 0) {
    return NextResponse.json(
      { ok: false, error: "MESSAGING_NO_RECIPIENTS" },
      { status: 400 },
    );
  }

  const result = await sendNotifications(
    recipients,
    parsed.data.subject,
    parsed.data.body,
  );
  return NextResponse.json({ ok: true, data: result });
}
