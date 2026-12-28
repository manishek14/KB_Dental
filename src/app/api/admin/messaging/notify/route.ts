import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { resolveRecipientsDetailed, sendNotifications } from "@/lib/admin/messaging";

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

  // Owner round §1 — the intended set is the POSTED set: every selected id
  // resolves to a delivery, a failure (with reason), or an explicit
  // "unresolved" skip. Nothing disappears silently.
  const intended = parsed.data.userIds.length;
  const { recipients, unresolved } = await resolveRecipientsDetailed(
    parsed.data.userIds,
  );

  const result = await sendNotifications(
    recipients,
    parsed.data.subject,
    parsed.data.body,
  );

  const skipped = unresolved.map((userId) => ({
    userId,
    reason: "USER_NOT_RESOLVED",
  }));
  const status =
    result.delivered === intended
      ? "full"
      : result.delivered > 0
        ? "partial"
        : "failed";

  // Owner round §1 — NEVER report overall success with zero deliveries:
  // delivered=0 -> 502 + ok:false; a partial send is 200 but status
  // "partial" (the UI renders partial as partial, not as success).
  const payload = {
    status,
    intended,
    delivered: result.delivered,
    failedCount: result.failed.length,
    skippedCount: skipped.length,
    failed: result.failed,
    skipped,
  };
  if (result.delivered === 0) {
    console.error("[notify] zero deliveries", {
      intended,
      failedCount: result.failed.length,
      skippedCount: skipped.length,
    });
    return NextResponse.json(
      { ok: false, error: "MESSAGING_NOT_DELIVERED", data: payload },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true, data: payload });
}
