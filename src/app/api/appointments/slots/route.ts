import { NextResponse, type NextRequest } from "next/server";
import { orchardFetch } from "@/lib/api/orchard-server";
import { isSaneClinicDate } from "@/lib/api/date-sanity";
import { getHolidayOverrides } from "@/lib/api/holiday-source";
import {
  isBlockedBookingDayIso,
  isFridayIso,
} from "@/lib/iran-holidays";

export const dynamic = "force-dynamic";

/**
 * Real slot availability (Banafsheh.Appointment on Orchard).
 * GET /api/appointments/slots?doctorUserId=...&date=yyyy-MM-dd[&durationMinutes=30]
 * -> Orchard GET /api/appointments/slots
 *
 * Owner requirement §5 — closed days are answered HERE, not by Orchard: the
 * merged holiday registry (maintained dataset over the static engine, cached
 * server-side) plus the Friday rule make this endpoint return an empty slot
 * list for any non-working day, so a direct/duplicated API call can never
 * render bookable times for a day the Jalali picker hides.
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

  // Owner §5 — belt-and-braces closure gate. getHolidayOverrides NEVER throws
  // (it degrades dataset -> cache -> engine), so the happy path always answers
  // from the merged registry; the catch pins the route contract on the static
  // engine check alone. Fridays are never part of the holiday record, hence
  // the explicit isFridayIso.
  try {
    const { map } = await getHolidayOverrides();
    if (map.has(date) || isFridayIso(date)) {
      return NextResponse.json({ ok: true, data: [] });
    }
  } catch {
    if (isBlockedBookingDayIso(date)) {
      return NextResponse.json({ ok: true, data: [] });
    }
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
