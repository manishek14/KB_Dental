import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Session observability alias of GET /api/auth/me.
 *
 * The panel historically probed /api/auth/session to observe auth state;
 * it now resolves through the exact same Orchard-backed session resolver
 * (httpOnly bs_access/bs_refresh cookies, transparent refresh rotation).
 * Returns { ok: true, data: { user } } with user=null for anonymous visitors.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ ok: true, data: { user } });
  } catch (error) {
    console.error("[auth/session]", error);
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: 500 }
    );
  }
}
