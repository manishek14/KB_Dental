import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { patientReview, reviewTokenUse } from "@/db/schema";
import {
  findCompletedVisitForPhone,
  getStaffAppointment,
} from "@/lib/api/staff-appointments";
import {
  normalizePhoneInput,
  IR_MOBILE_PATTERN,
} from "@/lib/validations/shared";
import { sha256Hex, verifyReviewToken } from "@/lib/review-token";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Owner round §4 — create a patient review (moderation-safe: every row lands
 * as status "pending"; the public slider reads ONLY "published").
 *
 * Two modes:
 *  a) self   { phone, patientName, rating, comment } — the server RE-CHECKS
 *     eligibility (>=1 PanelAppointment with status "completed" for that
 *     phone); client-sent eligibility is NEVER trusted. The qualifying
 *     appointment stored on the review is the phone's most recent completed
 *     visit.
 *  b) token  { token, patientName, rating, comment } — a signed, single-use
 *     discharge link (future SMS). The reviewer phone comes from the SIGNED
 *     payload, never from the client. Single-use is enforced by inserting
 *     sha256(raw) into ReviewTokenUse whose unique constraint fails on a
 *     second consume (409 REVIEW_TOKEN_ALREADY_USED). The bound appointment
 *     is re-checked as status "completed" at consume time.
 *
 * Every DB write is preceded by a phone-keyed rate limit (like
 * /api/auth/otp/send) and zod validation; all validation failures share one
 * opaque error code so the endpoint cannot be probed for data shape.
 */

const reviewFields = {
  // 3..80 chars AFTER trim (§4) — the same contract ValidatedField enforces.
  patientName: z.string().trim().min(3).max(80),
  rating: z.number().int().min(1).max(5),
  // 10..1000 chars AFTER trim (§4).
  comment: z.string().trim().min(10).max(1000),
};

const reviewSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("self"),
      phone: z.string().min(5).max(40),
      ...reviewFields,
    })
    .strict(),
  z
    .object({
      mode: z.literal("token"),
      token: z.string().min(20).max(1024),
      ...reviewFields,
    })
    .strict(),
]);

// Submission quota: five per phone per hour, plus an IP backstop. Genuine
// patients submit once per visit; the quotas only bite scripted abuse.
const PHONE_SUBMIT_LIMIT = 5;
const PHONE_SUBMIT_WINDOW_MS = 60 * 60_000;
const IP_SUBMIT_LIMIT = 20;
const IP_SUBMIT_WINDOW_MS = 60 * 60_000;

function tooManyRequests(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { ok: false, error: "REVIEW_RATE_LIMITED" },
    {
      status: 429,
      headers: { "Retry-After": String(Math.max(1, retryAfterSeconds)) },
    }
  );
}

/** Owner round §4: eligibility lives in ORCHARD (the backend that owns
 *  bookings) — Prisma PanelAppointment is sandbox-seed-only and empty in
 *  production. Returns the first Completed appointment for the phone. */
async function latestCompletedAppointment(
  phone: string
): Promise<{ appointmentId: string } | null | "unreachable" | "auth"> {
  const visit = await findCompletedVisitForPhone(phone);
  if (visit.ok) return { appointmentId: visit.appointmentId };
  // Owner round §7 — auth failure and downtime are DIFFERENT answers:
  // neither may read as "no completed visit".
  return visit.reason === "auth" ? "auth" : "unreachable";
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);

  if (!parsed.success) {
    // One opaque code for every shape failure (§4) — no field-level signal.
    return NextResponse.json(
      { ok: false, error: "REVIEW_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { mode } = parsed.data;

  if (mode === "self") {
    const { phone: rawPhone, patientName, rating, comment } = parsed.data;
    const phone = normalizePhoneInput(rawPhone);

    const ipKey = clientIpFrom(request.headers);
    const ipGate = rateLimit(
      `reviews:submit-ip:${ipKey}`,
      IP_SUBMIT_LIMIT,
      IP_SUBMIT_WINDOW_MS
    );
    if (!ipGate.allowed) return tooManyRequests(ipGate.retryAfterSeconds);

    if (!IR_MOBILE_PATTERN.test(phone)) {
      return NextResponse.json(
        { ok: false, error: "REVIEW_VALIDATION_FAILED" },
        { status: 400 }
      );
    }

    const phoneGate = rateLimit(
      `reviews:submit:${phone}`,
      PHONE_SUBMIT_LIMIT,
      PHONE_SUBMIT_WINDOW_MS
    );
    if (!phoneGate.allowed) return tooManyRequests(phoneGate.retryAfterSeconds);

    try {
      // §4: the server NEVER trusts a client eligibility claim.
      const qualifying = await latestCompletedAppointment(phone);
      if (qualifying === "unreachable") {
        // Backend OUTAGE must not read as "no completed visit" (502).
        return NextResponse.json(
          { ok: false, error: "REVIEW_BACKEND_UNAVAILABLE" },
          { status: 502 }
        );
      }
      if (qualifying === "auth") {
        // Owner round §7 — service-account AUTH failure is its own answer;
        // it must differ from both outage and "no history".
        return NextResponse.json(
          { ok: false, error: "REVIEW_BACKEND_AUTH" },
          { status: 502 }
        );
      }
      if (!qualifying) {
        // No completed visit on record -> NOT eligible (403).
        return NextResponse.json(
          { ok: false, error: "REVIEW_NOT_ELIGIBLE" },
          { status: 403 }
        );
      }

      await db.insert(patientReview).values({
        phone,
        patientName,
        rating,
        comment,
        status: "pending",
        source: "self",
        appointmentId: qualifying.appointmentId,
      });

      return NextResponse.json({ ok: true });
    } catch (error) {
      console.error("[reviews] self submission failed", error);
      return NextResponse.json(
        { ok: false, error: "REVIEW_SERVER_ERROR" },
        { status: 500 }
      );
    }
  }

  // ----- token mode (future SMS discharge link) ---------------------------
  const { token, patientName, rating, comment } = parsed.data;

  const verification = verifyReviewToken(token);
  if (!verification.ok) {
    // Brute-force guard on the HMAC secret: IP-keyed limit on every
    // failed verification (phone is not yet trustworthy here).
    const ipKey = clientIpFrom(request.headers);
    const gate = rateLimit(
      `reviews:token-verify:${ipKey}`,
      IP_SUBMIT_LIMIT,
      IP_SUBMIT_WINDOW_MS
    );
    if (!gate.allowed) return tooManyRequests(gate.retryAfterSeconds);

    const error =
      verification.reason === "expired"
        ? "REVIEW_TOKEN_EXPIRED"
        : "REVIEW_TOKEN_INVALID";
    return NextResponse.json({ ok: false, error }, { status: 403 });
  }

  const { appointmentId, phone } = verification.data;

  const tokenGate = rateLimit(
    `reviews:submit:${phone}`,
    PHONE_SUBMIT_LIMIT,
    PHONE_SUBMIT_WINDOW_MS
  );
  if (!tokenGate.allowed) return tooManyRequests(tokenGate.retryAfterSeconds);

  try {
    // The link was signed for a completed visit; re-check it STILL is (the
    // appointment could have been cancelled since signing) BEFORE burning
    // the single-use ledger row — a transient backend blip must not waste
    // a patient's one-shot link.
    const appointment = await getStaffAppointment(appointmentId);
    if (appointment.ok === false && appointment.reason === "unreachable") {
      return NextResponse.json(
        { ok: false, error: "REVIEW_BACKEND_UNAVAILABLE" },
        { status: 502 }
      );
    }
    if (
      appointment.ok === false ||
      appointment.appointment.status.toLowerCase() !== "completed"
    ) {
      return NextResponse.json(
        { ok: false, error: "REVIEW_NOT_ELIGIBLE" },
        { status: 403 }
      );
    }

    // SINGLE-USE: the sha256 of the raw token is the unique key. A UNIQUE
    // constraint violation on this insert means the link was already
    // consumed -> 409. Raw tokens are never stored; the hash alone cannot
    // mint or replay a link.
    await db.insert(reviewTokenUse).values({
      tokenHash: sha256Hex(token),
      appointmentId,
    });
  } catch (error) {
    // Drizzle wraps driver errors (DrizzleQueryError.cause); libsql surfaces
    // unique violations as SQLITE_CONSTRAINT with a UNIQUE message.
    const causeMessage = String(
      (error as { cause?: { message?: unknown } })?.cause?.message ??
        (error as { message?: unknown })?.message ??
        ""
    );
    if (causeMessage.includes("UNIQUE constraint failed")) {
      return NextResponse.json(
        { ok: false, error: "REVIEW_TOKEN_ALREADY_USED" },
        { status: 409 }
      );
    }
    console.error("[reviews] token consume failed", error);
    return NextResponse.json(
      { ok: false, error: "REVIEW_SERVER_ERROR" },
      { status: 500 }
    );
  }

  try {

    // §4: the reviewer phone comes from the SIGNED payload — the client
    // never supplies it in token mode.
    await db.insert(patientReview).values({
      phone,
      patientName,
      rating,
      comment,
      status: "pending",
      source: "token",
      appointmentId,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[reviews] token submission failed", error);
    return NextResponse.json(
      { ok: false, error: "REVIEW_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
