import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mapOrchardStatusError,
  orchardFetch,
} from "@/lib/api/orchard-server";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";
import { normalizePhone } from "@/lib/auth/phone";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — send a mobile OTP.
 * Forwards { identifier, purpose } to POST /api/auth/otp/send on Orchard
 * (purpose "register" re-issues the registration verification code, purpose
 * "login" sends a passwordless login code). The dev OTP code comes back as
 * `devCode` while no SMS provider is configured.
 *
 * SECURITY (Phase 14):
 *  - Rate limited per phone number (burst cooldown + window quota) and per
 *    client IP, BEFORE any upstream call, to deter SMS bombing and brute
 *    forcing. The limiter is in-memory: this deployment runs a single
 *    Next.js instance, which keeps it correct here; multi-instance deploys
 *    would need a shared store.
 *  - Account-existence signals from the backend (unknown phone, already
 *    registered, unverified) are normalized to an indistinguishable generic
 *    "accepted" response so the endpoint cannot be used to enumerate
 *    patients. The actual verification step still reports real errors.
 *  - OTP values are never logged (the backend SMS sender redacts them too).
 */

const otpSendSchema = z
  .object({
    identifier: z.string().trim().min(3).max(120),
    purpose: z.enum(["login", "register"]).default("login"),
  })
  .strict();

interface OrchardOtpResponse {
  message?: string;
  debugCode?: string | null;
  expiresAtUtc?: string;
}

/** Standard OTP lifetime on the backend (OtpService): 5 minutes. */
const GENERIC_OTP_TTL_SECONDS = 300;

// Cooldown: at most ONE send per phone per minute (the UI enforces a 60s
// resend countdown as well; this is the server-side backstop).
const PHONE_COOLDOWN_LIMIT = 1;
const PHONE_COOLDOWN_WINDOW_MS = 60_000;

// Quota: at most FIVE sends per phone per 10 minutes.
const PHONE_QUOTA_LIMIT = 5;
const PHONE_QUOTA_WINDOW_MS = 10 * 60_000;

// IP quota: at most TWENTY sends per client IP per 10 minutes.
const IP_QUOTA_LIMIT = 20;
const IP_QUOTA_WINDOW_MS = 10 * 60_000;

/** Existence-revealing Orchard errors normalized to a generic response. */
const ENUMERATION_ERRORS = new Set([
  "user_not_found",
  "profile_not_found",
  "phone_taken",
  "account_not_verified",
  "already_verified",
]);

function tooManyRequests(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { ok: false, error: "AUTH_OTP_RATE_LIMITED" },
    {
      status: 429,
      headers: { "Retry-After": String(Math.max(1, retryAfterSeconds)) },
    }
  );
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = otpSendSchema.safeParse(body);

  if (!parsed.success) {
    // Same validation response for malformed input — no existence signal.
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, purpose } = parsed.data;

  // ----- rate limits (checked BEFORE touching the backend) -----
  const phoneKey = normalizePhone(identifier) || identifier.toLowerCase();
  const ipKey = clientIpFrom(request.headers);

  const cooldown = rateLimit(
    `otp-send:cooldown:${purpose}:${phoneKey}`,
    PHONE_COOLDOWN_LIMIT,
    PHONE_COOLDOWN_WINDOW_MS
  );
  if (!cooldown.allowed) {
    return tooManyRequests(cooldown.retryAfterSeconds);
  }

  const phoneQuota = rateLimit(
    `otp-send:phone:${purpose}:${phoneKey}`,
    PHONE_QUOTA_LIMIT,
    PHONE_QUOTA_WINDOW_MS
  );
  if (!phoneQuota.allowed) {
    return tooManyRequests(phoneQuota.retryAfterSeconds);
  }

  const ipQuota = rateLimit(
    `otp-send:ip:${ipKey}`,
    IP_QUOTA_LIMIT,
    IP_QUOTA_WINDOW_MS
  );
  if (!ipQuota.allowed) {
    return tooManyRequests(ipQuota.retryAfterSeconds);
  }

  const { status, data } = await orchardFetch<OrchardOtpResponse>(
    "/auth/otp/send",
    {
      method: "POST",
      body: JSON.stringify({ identifier, purpose }),
    }
  );

  if (status !== 200 || !data) {
    const error = (data as { error?: string } | null)?.error;

    // Anti-enumeration: unknown/unregistered/already-registered numbers get
    // the exact same response shape as a real send. No SMS goes out, but the
    // caller learns nothing about whether the account exists.
    if (status !== 0 && ENUMERATION_ERRORS.has(error ?? "")) {
      return NextResponse.json({
        ok: true,
        data: { expiresInSec: GENERIC_OTP_TTL_SECONDS },
      });
    }

    return NextResponse.json(
      { ok: false, error: mapOrchardStatusError(status, error) },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  let expiresInSec: number | undefined;
  if (data.expiresAtUtc) {
    const expiresAt = new Date(data.expiresAtUtc).getTime();
    if (Number.isFinite(expiresAt)) {
      expiresInSec = Math.max(30, Math.round((expiresAt - Date.now()) / 1000));
    }
  }

  return NextResponse.json({
    ok: true,
    data: {
      expiresInSec,
      // SECURITY (defense in depth, audit P1): devCode is a Development-only
      // artifact of the Orchard OTP service (OtpIssueResult.DebugCode is
      // gated on environment.IsDevelopment()). If a production backend were
      // ever misconfigured with ASPNETCORE_ENVIRONMENT=Development, the
      // upstream would start returning debugCode — this relay must still
      // never forward it to browsers outside local development. A test OTP
      // can therefore never leak through this route in production, even with
      // a misconfigured backend.
      ...(data.debugCode && process.env.NODE_ENV === "development"
        ? { devCode: data.debugCode }
        : {}),
    },
  });
}
