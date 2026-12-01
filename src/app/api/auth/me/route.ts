import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — current session user.
 * Validated against Orchard's GET /api/auth/me with transparent
 * refresh-token rotation; null when the visitor is not signed in.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ ok: true, data: { user } });
  } catch (error) {
    console.error("[auth/me]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
