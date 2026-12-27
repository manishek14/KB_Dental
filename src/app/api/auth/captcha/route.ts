import { NextResponse } from "next/server";
import { generateCaptcha } from "@/lib/auth/captcha";

export const dynamic = "force-dynamic";

/**
 * Lightweight stateless CAPTCHA mint (hotfix §6C) — pairs with the register
 * route's server-side verification. The challenge is returned in the clear
 * (the user must read it to pass); the token is HMAC-signed so the answer it
 * binds cannot be forged client-side. No-store: every fetch is a fresh pair.
 */
export async function GET() {
  const { challenge, token } = generateCaptcha();
  return NextResponse.json(
    { ok: true, data: { challenge, token } },
    { headers: { "cache-control": "no-store" } }
  );
}
