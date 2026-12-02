import { NextResponse } from "next/server";
import { getOrchardDoctorsWithStatus } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Clinic doctors — proxied from the real Orchard backend
 * (Banafsheh.Clinic, GET /api/clinic/doctors).
 *
 * A 502 is returned only when Orchard itself is unreachable/erroring; an empty
 * published list is a legitimate 200 with data: [] (the UI shows its own
 * empty-state instead of reporting a server failure).
 */
export async function GET() {
  const { status, doctors } = await getOrchardDoctorsWithStatus();

  if (status !== 200) {
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  return NextResponse.json({ ok: true, data: doctors });
}
