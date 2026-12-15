import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mapOrchardStatusError,
  orchardFetch,
  saveAuthTokens,
  type OrchardLoginResponse,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — login.
 * Forwards { identifier, password } to POST /api/auth/login on Orchard.
 * On success the Orchard JWT pair (access + refresh) is stored in httpOnly
 * cookies and the mapped user profile is returned.
 */

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(120),
    password: z.string().min(1).max(72),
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
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;

  const { status, data } = await orchardFetch<OrchardLoginResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    }
  );

  if (status !== 200 || !data?.tokens?.accessToken) {
    const error = (data as { error?: string } | null)?.error;
    return NextResponse.json(
      {
        ok: false,
        error: mapOrchardStatusError(status, error, "AUTH_INVALID_CREDENTIALS"),
      },
      { status: status === 0 ? 502 : status === 200 ? 401 : status }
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
