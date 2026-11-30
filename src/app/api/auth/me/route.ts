import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Banafsheh.Identity — current session user (or null). */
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
