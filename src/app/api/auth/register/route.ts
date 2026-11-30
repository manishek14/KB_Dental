import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/crypto";
import { devCodeEnabled, issueOtp } from "@/lib/auth/otp";
import { registerSchema } from "@/lib/auth/validation";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity — register step 1 (info).
 * Creates the patient account (mobile-first; email optional) and issues
 * the mobile OTP for step 2 (verification).
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { fullName, phone, email, password, locale } = parsed.data;

  try {
    const existing = await db.patientAccount.findUnique({ where: { phone } });
    if (existing) {
      return NextResponse.json(
        { ok: false, error: "AUTH_PHONE_TAKEN" },
        { status: 409 }
      );
    }

    if (email) {
      const emailTaken = await db.patientAccount.findUnique({
        where: { email },
      });
      if (emailTaken) {
        return NextResponse.json(
          { ok: false, error: "AUTH_EMAIL_TAKEN" },
          { status: 409 }
        );
      }
    }

    const account = await db.patientAccount.create({
      data: {
        fullName,
        phone,
        email: email ?? null,
        passwordHash: hashPassword(password),
        locale,
      },
    });

    const { code, expiresAt } = await issueOtp(account.id, "register");

    return NextResponse.json(
      {
        ok: true,
        data: {
          phone,
          expiresInSec: Math.round((expiresAt.getTime() - Date.now()) / 1000),
          ...(devCodeEnabled() ? { devCode: code } : {}),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[auth/register]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
