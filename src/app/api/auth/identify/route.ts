import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { detectIdentifier, maskPhone, normalizePhone } from "@/lib/auth/phone";
import { loginIdentifySchema } from "@/lib/auth/validation";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity — single-identifier identification step.
 * Detects whether the login identifier is an email or a mobile number and
 * returns the available login methods. For emails the mobile is returned
 * masked (`091*****256`) so OTP verification can be communicated without
 * exposing the full number.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginIdentifySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier } = parsed.data;
  const kind = detectIdentifier(identifier);

  try {
    if (kind === "email") {
      const account = await db.patientAccount.findUnique({
        where: { email: identifier.toLowerCase() },
      });
      if (!account) {
        return NextResponse.json(
          { ok: false, error: "AUTH_ACCOUNT_NOT_FOUND" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        data: {
          kind: "email",
          maskedPhone: maskPhone(account.phone),
          hasPassword: Boolean(account.passwordHash),
        },
      });
    }

    if (kind === "phone") {
      const phone = normalizePhone(identifier);
      const account = phone
        ? await db.patientAccount.findUnique({ where: { phone } })
        : null;
      if (!account) {
        return NextResponse.json(
          { ok: false, error: "AUTH_ACCOUNT_NOT_FOUND" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        data: {
          kind: "phone",
          hasPassword: Boolean(account.passwordHash),
        },
      });
    }

    return NextResponse.json(
      { ok: false, error: "AUTH_INVALID_IDENTIFIER" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[auth/identify]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
