import { NextResponse, type NextRequest } from "next/server";
import { orchardFetch } from "@/lib/api/orchard-server";
import { isSaneClinicDate } from "@/lib/api/date-sanity";

export const dynamic = "force-dynamic";

/**
 * Real slot availability (Banafsheh.Appointment on Orchard).
 * GET /api/appointments/slots?doctorUserId=...&date=yyyy-MM-dd[&durationMinutes=30]
 * -> Orchard GET /api/appointments/slots
 */

interface OrchardSlot {
  date: string;
  startMinutes: number;
  endMinutes: number;
  available: boolean;
}

export async function GET(request: NextRequest) {
  const doctorUserId = request.nextUrl.searchParams.get("doctorUserId");
  const date = request.nextUrl.searchParams.get("date");
  const rawDuration =
    Number(request.nextUrl.searchParams.get("durationMinutes")) || 30;

  if (!doctorUserId || !date || !isSaneClinicDate(date)) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  // Clamp to sane bounds before forwarding (the Orchard side clamps too).
  const durationMinutes = Math.min(Math.max(rawDuration, 5), 240);

  const params = new URLSearchParams({
    doctorUserId,
    date,
    durationMinutes: String(durationMinutes),
  });

  const { status, data } = await orchardFetch<OrchardSlot[]>(
    `/appointments/slots?${params.toString()}`
  );

  if (status !== 200 || !Array.isArray(data)) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SERVER_ERROR" },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  return NextResponse.json({ ok: true, data });
}
