import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  getOrchardServicesWithStatus,
  getValidAccessToken,
  orchardFetch,
} from "@/lib/api/orchard-server";
import { normalizePhone } from "@/lib/auth/phone";
import { isSaneClinicDate } from "@/lib/api/date-sanity";

export const dynamic = "force-dynamic";

/**
 * Real appointment booking (Banafsheh.Appointment on Orchard).
 * POST /api/appointments -> Orchard POST /api/appointments
 * (guest or logged-in; when the visitor has an Orchard session the booking is
 * linked to their patient account automatically).
 *
 * Incoming payload keeps the frontend shape; the Next route resolves the
 * service details (name/duration/price) from the real clinic data so the
 * client cannot tamper with prices.
 *
 * Error contract (audit §4):
 *   CLINIC_UNAVAILABLE  — Orchard unreachable/erroring (502/5xx): NOT the
 *                         same thing as "the picked service does not exist".
 *   APPOINTMENT_SERVICE_NOT_FOUND — Orchard answered 200 but the service id
 *                         is unknown/unpublished (a real client mistake).
 *   APPOINTMENT_SLOT_UNAVAILABLE — the slot was taken between listing and
 *                         booking (409).
 *   APPOINTMENT_VALIDATION_FAILED — Orchard-side input rejections.
 */

const createSchema = z.object({
  fullName: z.string().trim().min(3).max(80),
  phone: z
    .string()
    .transform((value) => normalizePhone(value) ?? value)
    .refine((value) => /^09\d{9}$/),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((value) => value.includes("@"))
    .optional()
    .or(z.literal("").transform(() => undefined)),
  serviceId: z.string().min(1).max(64),
  doctorUserId: z.string().min(1).max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinutes: z.coerce.number().int().min(0).max(1439),
  notes: z.string().max(500).optional(),
});

interface OrchardAppointmentDto {
  appointmentId?: string;
  status?: string;
  date?: string;
  startMinutes?: number;
  price?: number;
  [key: string]: unknown;
}

function trackingCode(appointmentId: string): string {
  return `APT-${appointmentId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { fullName, phone, email, serviceId, doctorUserId, date, startMinutes, notes } =
    parsed.data;

  // Format alone is not enough: reject absurd dates (e.g. 8009-09-09) before
  // they can create real appointments on the backend.
  if (!isSaneClinicDate(date)) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  // Status-aware resolution: an Orchard outage (network error / 5xx) must
  // NEVER surface as "service not found" (which would tell the visitor the
  // clinic offers nothing and would let them blame the form). Only a genuine
  // 200 from Orchard may answer the not-found branch below.
  const { status: servicesStatus, services } = await getOrchardServicesWithStatus();

  if (servicesStatus !== 200) {
    console.error(
      `[appointments] orchard services unavailable (status ${servicesStatus}) — booking rejected as upstream failure`
    );
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: servicesStatus === 0 ? 502 : servicesStatus === 200 ? 400 : servicesStatus }
    );
  }

  const service = services.find((s) => s.contentItemId === serviceId);

  if (!service) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SERVICE_NOT_FOUND" },
      { status: 400 }
    );
  }

  const accessToken = await getValidAccessToken();

  const { status, data } = await orchardFetch<OrchardAppointmentDto>(
    "/appointments",
    {
      method: "POST",
      headers: accessToken
        ? { Authorization: `Bearer ${accessToken}` }
        : {},
      body: JSON.stringify({
        PatientName: fullName,
        PatientPhone: phone,
        GuestEmail: email ?? undefined,
        DoctorUserId: doctorUserId,
        ServiceId: service.contentItemId,
        ServiceName: service.title,
        DurationMinutes: service.durationMinutes || 30,
        Price: service.price ?? 0,
        Date: date,
        StartMinutes: startMinutes,
        Note: notes || undefined,
      }),
    }
  );

  if (status === 409) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SLOT_UNAVAILABLE" },
      { status: 409 }
    );
  }

  if (status !== 200 || !data?.appointmentId) {
    const error = (data as { error?: string } | null)?.error;
    console.error("[appointments] orchard error", status, error);

    // Trusted-backend rejections surface as validation failures so the UI can
    // prompt the user to correct their selection (price/name/duration sent by
    // the client are ignored by Orchard; see AppointmentService.SubmitAsync).
    if (
      error === "service_not_found" ||
      error === "doctor_not_found" ||
      error === "slot_in_past" ||
      error === "invalid_start_minutes" ||
      error === "invalid_date" ||
      error === "service_required" ||
      error === "doctor_required" ||
      error === "patient_name_required" ||
      error === "patient_phone_required"
    ) {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_VALIDATION_FAILED" },
        { status: 400 }
      );
    }

    if (error === "booking_failed") {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_SERVER_ERROR" },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SERVER_ERROR" },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        reference: trackingCode(data.appointmentId),
        appointmentId: data.appointmentId,
        status: data.status ?? "Pending",
      },
    },
    { status: 201 }
  );
}
