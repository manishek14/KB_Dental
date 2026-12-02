import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/session";

/**
 * Server-side guard for every /api/admin/* route handler.
 *
 * Rejects anonymous visitors AND authenticated non-admin users (a plain
 * patient session is NOT sufficient — only real manager roles pass).
 * Returns a NextResponse to send immediately, or null when the caller
 * may proceed.
 */
export async function guardAdminApi(): Promise<NextResponse | null> {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "FORBIDDEN", error_description: "Admin role required" },
      { status: 403 }
    );
  }
  return null;
}
