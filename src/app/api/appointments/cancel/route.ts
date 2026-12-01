import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  getValidAccessToken,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Real appointment cancellation (Banafsheh.Appointment on Orchard).
 * POST /api/appointments/cancel { appointmentId } -> Orchard
 * POST /api/appointments/{id}/cancel
 *
 * Orchard policy (server-enforced):
 *   - no cancellation within 60 minutes of the start time (too_late_to_cancel)
 *   - earlier patient cancellations of paid appointments: 15% penalty, 85% refund
 *   - free consultations: nothing to refund
 */

const cancelSchema = z
  .object({
    appointmentId: z.string().min(1).max(64),
    note: z.string().max(300).optional(),
  })
  .strict();

interface OrchardAppointmentDto {
  appointmentId?: string;
  status?: string;
  penaltyAmount?: number;
  refundAmount?: number;
  [key: string]: unknown;
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = cancelSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const accessToken = await getValidAccessToken();

  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  const { appointmentId, note } = parsed.data;

  const { status, data } = await orchardFetch<OrchardAppointmentDto>(
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(note ? { note } : {}),
    }
  );

  if (status !== 200 || !data?.appointmentId) {
    const error = (data as { error?: string } | null)?.error;

    if (error === "too_late_to_cancel") {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_TOO_LATE" },
        { status: 409 }
      );
    }
    if (error === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_FORBIDDEN" },
        { status: 403 }
      );
    }
    if (error === "not_found") {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_NOT_FOUND" },
        { status: 404 }
      );
    }
    if (error === "invalid_status") {
      return NextResponse.json(
        { ok: false, error: "APPOINTMENT_INVALID_STATUS" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SERVER_ERROR" },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      appointmentId: data.appointmentId,
      status: data.status ?? "CancelledByPatient",
      penaltyAmount: data.penaltyAmount ?? 0,
      refundAmount: data.refundAmount ?? 0,
    },
  });
}
