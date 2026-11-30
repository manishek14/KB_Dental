import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/crypto";
import {
  SESSION_COOKIE,
  createSession,
  sessionCookieOptions,
} from "@/lib/auth/session";
import { detectIdentifier, normalizePhone } from "@/lib/auth/phone";
import { loginPasswordSchema } from "@/lib/auth/validation";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity — login with password.
 * The identifier may be an email or a (normalized) Iranian mobile number.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginPasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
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

    if (!account || !account.passwordHash) {
      return NextResponse.json(
        { ok: false, error: "AUTH_INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    if (!verifyPassword(password, account.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: "AUTH_INVALID_CREDENTIALS" },
        { status: 401 }
      );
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
    console.error("[auth/login]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
