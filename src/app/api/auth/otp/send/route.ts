import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { devCodeEnabled, issueOtp } from "@/lib/auth/otp";
import { otpSendSchema } from "@/lib/auth/validation";
import { detectIdentifier, normalizePhone } from "@/lib/auth/phone";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity — send a mobile OTP (login or register purposes).
 * The identifier may be an email or a mobile number, so accounts that
 * registered with an email can still log in via OTP to their masked
 * mobile. Returns `devCode` while no SMS provider is configured.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = otpSendSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, purpose } = parsed.data;
  const kind = detectIdentifier(identifier);

  try {
    const account =
      kind === "email"
        ? await db.patientAccount.findUnique({
            where: { email: identifier.toLowerCase() },
          })
        : await db.patientAccount.findUnique({
            where: { phone: normalizePhone(identifier) ?? "" },
          });

    if (!account) {
      return NextResponse.json(
        { ok: false, error: "AUTH_ACCOUNT_NOT_FOUND" },
        { status: 404 }
      );
    }

    const { code, expiresAt } = await issueOtp(account.id, purpose);

    return NextResponse.json({
      ok: true,
      data: {
        expiresInSec: Math.round((expiresAt.getTime() - Date.now()) / 1000),
        ...(devCodeEnabled() ? { devCode: code } : {}),
      },
    });
  } catch (error) {
    console.error("[auth/otp/send]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
