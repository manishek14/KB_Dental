import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mapAuthError,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — send a mobile OTP.
 * Forwards { identifier, purpose } to POST /api/auth/otp/send on Orchard
 * (purpose "register" re-issues the registration verification code, purpose
 * "login" sends a passwordless login code). The dev OTP code comes back as
 * `devCode` while no SMS provider is configured.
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

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = otpSendSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, purpose } = parsed.data;

  const { status, data } = await orchardFetch<OrchardOtpResponse>(
    "/auth/otp/send",
    {
      method: "POST",
      body: JSON.stringify({ identifier, purpose }),
    }
  );

  if (status !== 200 || !data) {
    const error = (data as { error?: string } | null)?.error;
    return NextResponse.json(
      { ok: false, error: mapAuthError(error) },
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
      ...(data.debugCode ? { devCode: data.debugCode } : {}),
    },
  });
}
