import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mapOrchardStatusError,
  orchardFetch,
  saveAuthTokens,
  type OrchardLoginResponse,
} from "@/lib/api/orchard-server";
import { normalizePhone } from "@/lib/auth/phone";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — verify a mobile OTP.
 *   purpose "register" -> POST /api/auth/verify-otp { PhoneNumber, code }
 *   purpose "login"    -> POST /api/auth/login { identifier, OtpCode }
 * Both return the Orchard JWT pair, stored in httpOnly cookies on success.
 */

const otpVerifySchema = z
  .object({
    identifier: z.string().trim().min(3).max(120),
    code: z.string().trim().regex(/^\d{6}$/),
    purpose: z.enum(["login", "register"]).default("login"),
  })
  .strict();

function toSessionUser(me: OrchardLoginResponse["user"]) {
  return {
    id: me.userId,
    fullName: me.fullName || me.userName,
    phone: me.phoneNumber ?? "",
    email: me.email ?? null,
    roles: Array.isArray(me.roles) ? me.roles : [],
  };
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = otpVerifySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, code, purpose } = parsed.data;

  const { status, data } =
    purpose === "register"
      ? await orchardFetch<OrchardLoginResponse>("/auth/verify-otp", {
          method: "POST",
          body: JSON.stringify({
            PhoneNumber: normalizePhone(identifier) ?? identifier,
            code,
          }),
        })
      : await orchardFetch<OrchardLoginResponse>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ identifier, OtpCode: code }),
        });

  if (status !== 200 || !data?.tokens?.accessToken) {
    const error = (data as { error?: string } | null)?.error;
    return NextResponse.json(
      {
        ok: false,
        error: mapOrchardStatusError(status, error, "AUTH_INVALID_OTP"),
      },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  await saveAuthTokens({
    accessToken: data.tokens.accessToken,
    refreshToken: data.tokens.refreshToken,
    accessTokenExpiresAtUtc: data.tokens.accessTokenExpiresAtUtc,
  });

  return NextResponse.json({
    ok: true,
    data: { user: toSessionUser(data.user) },
  });
}
