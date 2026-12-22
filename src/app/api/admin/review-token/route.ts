import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { normalizePhoneInput, IR_MOBILE_PATTERN } from "@/lib/validations/shared";
import { signReviewToken } from "@/lib/review-token";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Owner round §4 — THE FUTURE SMS-DISCHARGE HOOK.
 *
 * POST /api/admin/review-token { appointmentId }
 * Admin-guarded minting of a single-use review link for a COMPLETED
 * appointment. Today the panel/CLI can mint links for testing; later the
 * SMS provider can call this server-side right after a visit is marked
 * completed and append `data.token` to the discharge text message
 * («SMS sending can be wired later — endpoint + page must exist», owner §4).
 *
 * ADMIN ROLE REQUIRED (guardAdminApi, same as /api/admin/[entity]) — minting
 * eligibility tokens is privileged by definition; the anonymous self-serve
 * path is the eligibility probe + moderated self review.
 */

const mintSchema = z
  .object({
    appointmentId: z.string().min(1).max(64),
  })
  .strict();

// Modest IP quota (admin sessions are trusted but the route stays cheap to
// reason about; keys rotate per appointment so per-phone limiting is moot).
const IP_LIMIT = 30;
const IP_WINDOW_MS = 10 * 60_000;

export async function POST(request: Request) {
  // Guard FIRST, exactly like src/app/api/admin/[entity]/route.ts.
  const denied = await guardAdminApi();
  if (denied) return denied;

  const body: unknown = await request.json().catch(() => null);
  const parsed = mintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "REVIEW_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const ipGate = rateLimit(
    `review-token:ip:${clientIpFrom(request.headers)}`,
    IP_LIMIT,
    IP_WINDOW_MS
  );
  if (!ipGate.allowed) {
    return NextResponse.json(
      { ok: false, error: "REVIEW_RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(ipGate.retryAfterSeconds) },
      }
    );
  }

  try {
    // The appointment lives in ORCHARD (the backend that owns bookings);
    // Prisma PanelAppointment is empty in production.
    const { getOrchardAppointment } = await import("@/lib/orchard");
    const lookup = await getOrchardAppointment(parsed.data.appointmentId);
    if (lookup.ok === false && lookup.reason === "unreachable") {
      return NextResponse.json(
        { ok: false, error: "REVIEW_BACKEND_UNAVAILABLE" },
        { status: 502 }
      );
    }

    // §4: links may only be minted for visits that actually happened —
    // Orchard status "Completed" is the ONLY qualifying status.
    if (
      lookup.ok === false ||
      lookup.appointment.status.toLowerCase() !== "completed"
    ) {
      return NextResponse.json(
        { ok: false, error: "REVIEW_NOT_ELIGIBLE" },
        { status: 403 }
      );
    }

    // The phone is bound INTO the signature at mint time; the consume flow
    // never accepts a client-supplied phone in token mode.
    const phone = normalizePhoneInput(lookup.appointment.patientPhone);
    if (!IR_MOBILE_PATTERN.test(phone)) {
      // Data-integrity anomaly (completed visit with an unnormalizable
      // phone): never mint — the review would be unattributable.
      console.error("[admin/review-token] stored phone failed normalization");
      return NextResponse.json(
        { ok: false, error: "REVIEW_VALIDATION_FAILED" },
        { status: 400 }
      );
    }

    const token = signReviewToken({
      appointmentId: lookup.appointment.appointmentId,
      phone,
    });
    return NextResponse.json({ ok: true, data: { token } });
  } catch (error) {
    console.error("[admin/review-token] mint failed", error);
    return NextResponse.json(
      { ok: false, error: "REVIEW_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
