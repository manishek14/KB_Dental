import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyOtp } from "@/lib/auth/otp";
import {
  SESSION_COOKIE,
  createSession,
  sessionCookieOptions,
} from "@/lib/auth/session";
import { otpVerifySchema } from "@/lib/auth/validation";
import { detectIdentifier, normalizePhone } from "@/lib/auth/phone";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity — verify a mobile OTP.
 * `register` purpose marks the mobile as verified; `login` purpose
 * signs the patient in. Both create a session cookie on success.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = otpVerifySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, code, purpose } = parsed.data;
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

    const result = await verifyOtp(account.id, purpose, code);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 400 }
      );
    }

    if (purpose === "register" && !account.mobileVerified) {
      await db.patientAccount.update({
        where: { id: account.id },
        data: { mobileVerified: true },
      });
    }

    const token = await createSession(account.id);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions);

    return NextResponse.json({
      ok: true,
      data: {
        user: {
          id: account.id,
          fullName: account.fullName,
          phone: account.phone,
          email: account.email,
          roles: ["Patient"],
        },
      },
    });
  } catch (error) {
    console.error("[auth/otp/verify]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
