import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  normalizePhoneInput,
  IR_MOBILE_PATTERN,
} from "@/lib/validations/shared";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Owner round §4 — pre-flight eligibility probe for the public "add review"
 * dialog. Answers ONLY { eligible: true|false }; the actual submission route
 * (/api/reviews, self mode) re-checks eligibility server-side, so a lying
 * client can never get a review stored.
 *
 * "Completed visit" = PanelAppointment.status === "completed" ONLY
 * (confirmed / pending_payment never qualify).
 *
 * Enumeration posture (owner-specified UX): an unknown phone still answers
 * eligible:false — the dialog must show the same "no completed visit"
 * message to visitors without history, exactly as to unknown numbers. No
 * further existence signal is exposed.
 *
 * Rate limited phone-keyed + IP-quota like /api/auth/otp/send (§4).
 */

const eligibilitySchema = z
  .object({
    phone: z.string().min(5).max(40),
  })
  .strict();

// Burst guard: ten checks per phone per 10 minutes (the dialog calls this
// once per attempt; the limit only matters for scripted probing).
const PHONE_LIMIT = 10;
const PHONE_WINDOW_MS = 10 * 60_000;
const IP_LIMIT = 30;
const IP_WINDOW_MS = 10 * 60_000;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = eligibilitySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "REVIEW_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  // Owner round §2 normalizer: Persian/Arabic digits + all dial shapes fold
  // onto the canonical 09xxxxxxxxx form before any lookup.
  const phone = normalizePhoneInput(parsed.data.phone);

  // Phone-keyed rate limit (IP quota as the backstop for junk input).
  const ipKey = clientIpFrom(request.headers);
  const phoneGate = rateLimit(
    `reviews:eligibility:${phone || ipKey}`,
    PHONE_LIMIT,
    PHONE_WINDOW_MS
  );
  if (!phoneGate.allowed) {
    return NextResponse.json(
      { ok: false, error: "REVIEW_RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(phoneGate.retryAfterSeconds) },
      }
    );
  }
  const ipGate = rateLimit(
    `reviews:eligibility-ip:${ipKey}`,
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

  // Shape-invalid input (not an Iranian mobile after normalization) is a
  // validation failure, not an eligibility answer.
  if (!IR_MOBILE_PATTERN.test(phone)) {
    return NextResponse.json(
      { ok: false, error: "REVIEW_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  try {
    const patient = await db.panelPatient.findFirst({
      where: { phone },
      select: { id: true },
    });

    let eligible = false;
    if (patient) {
      // §4: ONLY status "completed" proves a real, finished clinic visit.
      const completedCount = await db.panelAppointment.count({
        where: { patientId: patient.id, status: "completed" },
      });
      eligible = completedCount >= 1;
    }

    return NextResponse.json({ ok: true, data: { eligible } });
  } catch (error) {
    // Fail-soft: a reviews outage must never take the dialog down — the UI
    // falls back to its generic error message. Nothing identifying is
    // logged beyond the error itself.
    console.error("[reviews/eligibility] lookup failed", error);
    return NextResponse.json(
      { ok: false, error: "REVIEW_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
