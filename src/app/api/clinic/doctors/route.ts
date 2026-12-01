import { NextResponse } from "next/server";
import { getOrchardDoctors } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Clinic doctors — proxied from the real Orchard backend
 * (Banafsheh.Clinic, GET /api/clinic/doctors).
 */
export async function GET() {
  const doctors = await getOrchardDoctors();

  if (!doctors.length) {
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, data: doctors });
}
