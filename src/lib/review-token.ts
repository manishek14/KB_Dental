import "server-only";

import { createHmac, createHash, timingSafeEqual } from "node:crypto";

/**
 * Owner round §4 — signed, single-use review tokens for the future SMS
 * discharge message.
 *
 * Format: `v1.<base64url(payload)>.<hmacSha256Hex>`
 *   payload = compact JSON { appt, phone, exp } (exp in SECONDS, epoch)
 *
 * Security properties:
 *  - HMAC-SHA256 binds the token to the instance secret, so link contents
 *    cannot be forged (eligibility is proven by the secret, not by trusting
 *    the client).
 *  - 14-day expiry is carried INSIDE the signed payload.
 *  - Single-use is enforced OUTSIDE this module by storing sha256(raw) in
 *    ReviewTokenUse (unique constraint) — raw tokens are never persisted.
 *  - Signature comparison uses timingSafeEqual (no timing oracle).
 *
 * Secret chain (owner §4): REVIEW_TOKEN_SECRET (instance-local, generated and
 * persisted by .zcode-site-assets/start.sh, never logged) ?? NEXTAUTH_SECRET
 * ?? a development-only fallback so local dev does not explode. The fallback
 * is documented here and in the deploy runbook — it must never reach a real
 * instance (start.sh always provisions REVIEW_TOKEN_SECRET there).
 */

const TOKEN_VERSION = "v1";
/** Review links stay usable for two weeks after discharge (owner §4). */
export const REVIEW_TOKEN_TTL_SECONDS = 14 * 24 * 60 * 60;

function reviewTokenSecret(): string {
  return (
    process.env.REVIEW_TOKEN_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    // Dev-only last resort (see module docblock). Instance-local secret is
    // injected by start.sh in real deployments; never logged anywhere.
    "banafsheh-dev-review-secret"
  );
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

/** HMAC-SHA256 over `v1.<payload>` so the version tag is covered too. */
function signPayload(payloadB64: string): string {
  return createHmac("sha256", reviewTokenSecret())
    .update(`${TOKEN_VERSION}.${payloadB64}`)
    .digest("hex");
}

export interface ReviewTokenPayload {
  /** The qualifying (completed) appointment the link was signed for. */
  appt: string;
  /** Normalized reviewer phone bound at signing time (never client-supplied). */
  phone: string;
  /** Expiry, epoch seconds. */
  exp: number;
}

/** Public (verified) shape — `appt` is exposed as `appointmentId`. */
export interface ReviewTokenData {
  appointmentId: string;
  phone: string;
  exp: number;
}

export type ReviewTokenVerifyResult =
  | { ok: true; data: ReviewTokenData }
  | { ok: false; reason: "malformed" | "expired" | "bad_signature" };

/**
 * Sign a review token for a completed appointment (owner §4 — the SMS
 * discharge hook). Callers MUST have verified the appointment is
 * status === "completed" before signing.
 */
export function signReviewToken(input: {
  appointmentId: string;
  phone: string;
}): string {
  const payload: ReviewTokenPayload = {
    appt: input.appointmentId,
    phone: input.phone,
    exp: Math.floor(Date.now() / 1000) + REVIEW_TOKEN_TTL_SECONDS,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  return `${TOKEN_VERSION}.${payloadB64}.${signPayload(payloadB64)}`;
}

/**
 * Verify signature + expiry. Returns a discriminated result — the token
 * landing page maps each reason to a localized error card, and the consume
 * API additionally enforces single-use via ReviewTokenUse.
 */
export function verifyReviewToken(token: string): ReviewTokenVerifyResult {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION || !parts[1] || !parts[2]) {
    return { ok: false, reason: "malformed" };
  }

  const [, payloadB64, signature] = parts;

  let raw: string;
  let data: { appt?: unknown; phone?: unknown; exp?: unknown };
  try {
    raw = base64UrlDecode(payloadB64);
    data = JSON.parse(raw) as {
      appt?: unknown;
      phone?: unknown;
      exp?: unknown;
    };
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (
    typeof data.appt !== "string" ||
    typeof data.phone !== "string" ||
    typeof data.exp !== "number"
  ) {
    return { ok: false, reason: "malformed" };
  }

  const expected = Buffer.from(signPayload(payloadB64), "hex");
  const received = Buffer.from(signature, "hex");
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return { ok: false, reason: "bad_signature" };
  }

  if (data.exp * 1000 <= Date.now()) {
    return { ok: false, reason: "expired" };
  }

  return {
    ok: true,
    data: {
      appointmentId: data.appt,
      phone: data.phone,
      exp: data.exp,
    },
  };
}

/**
 * sha256 hex of the RAW token — the ONLY representation persisted (see
 * ReviewTokenUse.tokenHash). Raw tokens never touch the database or logs.
 */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
