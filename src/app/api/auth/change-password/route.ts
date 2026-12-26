import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearAuthTokens,
  getValidAccessToken,
  mapAuthError,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Owner round §2C — panel settings change-password.
 * Forwards { currentPassword, newPassword } to the Orchard endpoint
 * POST /api/auth/change-password (Banafsheh.Identity) with the signed-in
 * user's JWT. The backend re-verifies the current password, runs the
 * Identity password policy on the new one and REVOKES every refresh token
 * of the account on success — so this session's cookie pair is dead the
 * moment the change lands; the cookies are cleared here and the client
 * redirects to /login (the panel never keeps a half-authenticated state).
 */

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(8).max(72),
  })
  .strict();

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const accessToken = await getValidAccessToken();

  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  const { status, data } = await orchardFetch<{ ok?: boolean; error?: string }>(
    "/auth/change-password",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      }),
    }
  );

  if (status === 0) {
    return NextResponse.json(
      { ok: false, error: "AUTH_BACKEND_UNAVAILABLE" },
      { status: 502 }
    );
  }

  if (status !== 200 || !data?.ok) {
    const error = data?.error;
    return NextResponse.json(
      {
        ok: false,
        error:
          error === "wrong_current_password"
            ? "AUTH_WRONG_CURRENT_PASSWORD"
            : mapAuthError(error),
      },
      { status: status === 400 ? 400 : 502 }
    );
  }

  // Success: every refresh token of the account is revoked upstream —
  // drop the (now invalid) cookie pair so the client signs out cleanly.
  await clearAuthTokens();

  return NextResponse.json({ ok: true });
}
