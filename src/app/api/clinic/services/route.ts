import { NextResponse } from "next/server";
import { getOrchardServices } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Clinic services — proxied from the real Orchard backend
 * (Banafsheh.Clinic, GET /api/clinic/services).
 */
export async function GET() {
  const services = await getOrchardServices();

  if (!services.length) {
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, data: services });
}
