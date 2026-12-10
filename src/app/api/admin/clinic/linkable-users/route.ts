import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { getOrchardLinkableUsers } from "@/lib/orchard";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/clinic/linkable-users — ADMIN ROLE REQUIRED.
 *
 * Proxies the ManageClinic-guarded Orchard account list that feeds the doctor
 * form's account picker: operators select a REAL Orchard account for
 * LinkedUserId instead of typing a raw id (which the backend now validates).
 */
export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const users = await getOrchardLinkableUsers();
  return NextResponse.json({ ok: true, data: users });
}
