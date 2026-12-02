import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import type { PanelOverview } from "@/lib/panel-types";
import {
  getOrchardDoctors,
  getValidAccessToken,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Patient panel endpoint.
 *
 * Appointments now come from the REAL Orchard backend
 * (Banafsheh.Appointment, GET /api/appointments/mine with the visitor's JWT)
 * whenever the user is signed in; cancellation is forwarded to
 * POST /api/appointments/{id}/cancel with Orchard's policy
 * (1-hour cutoff, 15% penalty / 85% refund) enforced server-side.
 *
 * Invoices, messages, treatment sessions and settings remain on the SQLite
 * demo store, which is also the fallback when the visitor is not signed in.
 */

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("message.read"), id: z.string().min(1) }),
  z.object({ type: z.literal("invoice.pay"), id: z.string().min(1) }),
  z.object({ type: z.literal("appointment.cancel"), id: z.string().min(1) }),
  z.object({
    type: z.literal("settings.update"),
    smsReminder: z.boolean().optional(),
    emailNotices: z.boolean().optional(),
  }),
]);

interface OrchardAppointment {
  appointmentId: string;
  patientName?: string;
  patientPhone?: string;
  doctorUserId?: string;
  serviceId?: string;
  serviceName?: string;
  startTimeUtc?: string;
  endTimeUtc?: string;
  status?: string;
  price?: number;
  penaltyAmount?: number;
  refundAmount?: number;
  date?: string;
  startMinutes?: number;
}

interface OrchardMineResponse {
  items?: OrchardAppointment[];
  total?: number;
}

function toPanelStatus(status?: string): PanelOverview["appointments"][number]["status"] {
  switch (status) {
    case "Confirmed":
      return "confirmed";
    case "Completed":
      return "completed";
    case "CancelledByPatient":
    case "CancelledByClinic":
    case "NoShow":
      return "cancelled";
    default:
      return "pending_payment"; // Pending
  }
}

function trackingCode(appointmentId: string): string {
  return `APT-${appointmentId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

async function getRealAppointments(
  accessToken: string
): Promise<PanelOverview["appointments"] | null> {
  const { status, data } = await orchardFetch<OrchardMineResponse>(
    "/appointments/mine?page=1&pageSize=100",
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (status !== 200 || !Array.isArray(data?.items)) {
    return null;
  }

  const doctors = await getOrchardDoctors();
  const doctorNames = new Map(
    doctors
      .filter((d) => d.doctorUserId)
      .map((d) => [d.doctorUserId as string, d.fullName])
  );

  return (data?.items ?? []).map((appointment) => ({
    id: appointment.appointmentId,
    code: trackingCode(appointment.appointmentId),
    service: appointment.serviceName || "-",
    doctor:
      (appointment.doctorUserId && doctorNames.get(appointment.doctorUserId)) ||
      "-",
    startAt:
      appointment.startTimeUtc ??
      (appointment.date
        ? new Date(`${appointment.date}T00:00:00Z`).toISOString()
        : new Date().toISOString()),
    durationMin:
      appointment.startTimeUtc && appointment.endTimeUtc
        ? Math.max(
            15,
            Math.round(
              (new Date(appointment.endTimeUtc).getTime() -
                new Date(appointment.startTimeUtc).getTime()) /
                60000
            )
          )
        : 30,
    price: appointment.price ?? null,
    status: toPanelStatus(appointment.status),
  }));
}

const CLINIC_INFO: PanelOverview["clinic"] = {
  phone: "+989154771175",
  emergencyPhone: "+989154771175",
  address: "مشهد، منطقه فرامرز عباسی، بین مهدی و سمانه، پلاک ۲۰۳",
  hours: "شنبه تا پنجشنبه، ۹:۰۰ تا ۲۱:۰۰",
};

async function getOverview(): Promise<PanelOverview | null> {
  const patient = await db.panelPatient.findFirst({
    include: {
      appointments: { orderBy: { startAt: "desc" } },
      invoices: { orderBy: { createdAt: "desc" } },
      messages: { orderBy: { createdAt: "desc" } },
      sessions: { orderBy: { number: "asc" } },
      settings: true,
    },
  });

  // Real appointments win over the demo store whenever the visitor has a
  // valid Orchard session; the demo rows remain the fallback for guests.
  let appointments: PanelOverview["appointments"] | null = patient
    ? patient.appointments.map((a) => ({
        id: a.id,
        code: a.code,
        service: a.service,
        doctor: a.doctor,
        startAt: a.startAt.toISOString(),
        durationMin: a.durationMin,
        price: a.price,
        status: a.status as PanelOverview["appointments"][number]["status"],
      }))
    : null;

  const accessToken = await getValidAccessToken();
  if (accessToken) {
    const real = await getRealAppointments(accessToken);
    if (real) {
      appointments = real;
    }
  }

  if (!patient && !appointments) {
    // No demo store and no Orchard session: nothing to show.
    return null;
  }

  const profile: PanelOverview["profile"] = patient
    ? {
        fullName: patient.fullName,
        phone: patient.phone,
        email: patient.email,
        nationalId: patient.nationalId,
        birthDate: patient.birthDate,
        loyaltyPoints: patient.loyaltyPoints,
      }
    : {
        fullName: "",
        phone: "",
        email: "",
        nationalId: "",
        birthDate: "",
        loyaltyPoints: 0,
      };

  return {
    profile,
    appointments: appointments ?? [],
    invoices: patient
      ? patient.invoices.map((i) => ({
          id: i.id,
          code: i.code,
          title: i.title,
          amount: i.amount,
          dueAt: i.dueAt ? i.dueAt.toISOString() : null,
          paidAt: i.paidAt ? i.paidAt.toISOString() : null,
          status: i.status as PanelOverview["invoices"][number]["status"],
        }))
      : [],
    messages: patient
      ? patient.messages.map((m) => ({
          id: m.id,
          subject: m.subject,
          body: m.body,
          sender: m.sender,
          isRead: m.isRead,
          createdAt: m.createdAt.toISOString(),
        }))
      : [],
    sessions: patient
      ? patient.sessions.map((s) => ({
          id: s.id,
          planTitle: s.planTitle,
          number: s.number,
          title: s.title,
          status: s.status as PanelOverview["sessions"][number]["status"],
          startAt: s.startAt ? s.startAt.toISOString() : null,
          note: s.note,
        }))
      : [],
    settings: {
      smsReminder: patient?.settings?.smsReminder ?? true,
      emailNotices: patient?.settings?.emailNotices ?? false,
      darkMode: patient?.settings?.darkMode ?? true,
    },
    clinic: CLINIC_INFO,
  };
}

export async function GET() {
  try {
    const data = await getOverview();
    if (!data) {
      return NextResponse.json(
        { ok: false, error: "PANEL_NOT_SEEDED" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error("[panel] overview failed", error);
    return NextResponse.json(
      { ok: false, error: "PANEL_UNAVAILABLE" },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "INVALID_ACTION" }, {
      status: 400,
    });
  }

  const action = parsed.data;

  switch (action.type) {
    case "appointment.cancel": {
      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        return NextResponse.json(
          { ok: false, error: "AUTH_REQUIRED" },
          { status: 401 }
        );
      }

      const { status, data } = await orchardFetch<{ error?: string }>(
        `/appointments/${encodeURIComponent(action.id)}/cancel`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({}),
        }
      );

      if (status !== 200) {
        const error = data?.error;
        const mapped =
          error === "too_late_to_cancel"
            ? "APPOINTMENT_TOO_LATE"
            : error === "invalid_status"
              ? "APPOINTMENT_INVALID_STATUS"
              : error === "forbidden"
                ? "APPOINTMENT_FORBIDDEN"
                : "PANEL_ACTION_FAILED";
        return NextResponse.json(
          { ok: false, error: mapped },
          { status: status === 0 ? 502 : status === 200 ? 400 : status }
        );
      }
      break;
    }
    case "message.read": {
      await db.panelMessage.update({
        where: { id: action.id },
        data: { isRead: true },
      });
      break;
    }
    case "invoice.pay": {
      const invoice = await db.panelInvoice.findUnique({
        where: { id: action.id },
      });
      if (!invoice || invoice.status !== "unpaid") {
        return NextResponse.json(
          { ok: false, error: "INVOICE_NOT_PAYABLE" },
          { status: 409 }
        );
      }
      await db.panelInvoice.update({
        where: { id: action.id },
        data: { status: "paid", paidAt: new Date() },
      });
      break;
    }
    case "settings.update": {
      const patient = await db.panelPatient.findFirst({ select: { id: true } });
      if (!patient) {
        return NextResponse.json(
          { ok: false, error: "PANEL_NOT_SEEDED" },
          { status: 404 }
        );
      }
      await db.panelSettings.upsert({
        where: { patientId: patient.id },
        create: {
          patientId: patient.id,
          smsReminder: action.smsReminder ?? true,
          emailNotices: action.emailNotices ?? false,
        },
        update: {
          ...(action.smsReminder !== undefined
            ? { smsReminder: action.smsReminder }
            : {}),
          ...(action.emailNotices !== undefined
            ? { emailNotices: action.emailNotices }
            : {}),
        },
      });
      break;
    }
  }

  return NextResponse.json({ ok: true });
}
