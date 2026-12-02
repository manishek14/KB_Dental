import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import type { PanelOverview } from "@/lib/panel-types";
import { clinicContact } from "@/lib/utils/constants";
import { getSessionUser } from "@/lib/auth/session";
import {
  getOrchardDoctors,
  getValidAccessToken,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Patient panel endpoint — PERSONAL DATA, SESSION REQUIRED.
 *
 * Every request must carry a valid Orchard session; the visitor only ever
 * sees their own records:
 *  - Appointments come from the REAL Orchard backend
 *    (GET /api/appointments/mine with the visitor's JWT; cancellation is
 *    forwarded to POST /api/appointments/{id}/cancel with Orchard's policy
 *    (1-hour cutoff, 15% penalty / 85% refund) enforced server-side).
 *  - Invoices, messages, treatment sessions and settings live in the local
 *    demo store and are matched to the session user by normalized phone
 *    number. Guests and unmatched accounts get an empty panel — never
 *    another patient's data (the old unscoped findFirst() is gone).
 *  - Marking an invoice paid is a SANDBOX-only simulation
 *    (PAYMENTS_SANDBOX=true); it is rejected in production unless a real
 *    payment gateway flow sets the flag explicitly.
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

/** Payments sandbox switch: invoice "pay" is a demo simulation ONLY. */
const PAYMENTS_SANDBOX = process.env.PAYMENTS_SANDBOX === "true";

/**
 * Normalize Iranian mobile numbers for matching (09123456789 / +98915... /
 * 0removals) — keeps Orchard's stored phone format and the demo store's
 * format comparable.
 */
function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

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
  phone: clinicContact.phoneE164,
  emergencyPhone: clinicContact.phoneE164,
  address: clinicContact.addressFa,
  hours: "شنبه تا پنجشنبه، ۹:۰۰ تا ۲۱:۰۰",
};

async function getOverview(
  sessionPhone: string
): Promise<PanelOverview | null> {
  // Demo store is matched to the signed-in patient only — an unscoped
  // findFirst() would leak the first patient's records to anyone.
  const patient = sessionPhone
    ? (await db.panelPatient.findMany()).find(
        (p) => normalizePhone(p.phone) === sessionPhone
      ) ?? null
    : null;

  const enriched = patient
    ? await db.panelPatient.findUnique({
        where: { id: patient.id },
        include: {
          appointments: { orderBy: { startAt: "desc" } },
          invoices: { orderBy: { createdAt: "desc" } },
          messages: { orderBy: { createdAt: "desc" } },
          sessions: { orderBy: { number: "asc" } },
          settings: true,
        },
      })
    : null;

  // Real appointments win over the demo store whenever the visitor has a
  // valid Orchard session; the demo rows remain a per-patient fallback.
  let appointments: PanelOverview["appointments"] | null = enriched
    ? enriched.appointments.map((a) => ({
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

  if (!enriched && !appointments) {
    // Signed in, but no demo store linked and no Orchard appointments.
    return null;
  }

  const profile: PanelOverview["profile"] = enriched
    ? {
        fullName: enriched.fullName,
        phone: enriched.phone,
        email: enriched.email,
        nationalId: enriched.nationalId,
        birthDate: enriched.birthDate,
        loyaltyPoints: enriched.loyaltyPoints,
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
    invoices: enriched
      ? enriched.invoices.map((i) => ({
          id: i.id,
          code: i.code,
          title: i.title,
          amount: i.amount,
          dueAt: i.dueAt ? i.dueAt.toISOString() : null,
          paidAt: i.paidAt ? i.paidAt.toISOString() : null,
          status: i.status as PanelOverview["invoices"][number]["status"],
        }))
      : [],
    messages: enriched
      ? enriched.messages.map((m) => ({
          id: m.id,
          subject: m.subject,
          body: m.body,
          sender: m.sender,
          isRead: m.isRead,
          createdAt: m.createdAt.toISOString(),
        }))
      : [],
    sessions: enriched
      ? enriched.sessions.map((s) => ({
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
      smsReminder: enriched?.settings?.smsReminder ?? true,
      emailNotices: enriched?.settings?.emailNotices ?? false,
      darkMode: enriched?.settings?.darkMode ?? true,
    },
    clinic: CLINIC_INFO,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  try {
    const data = await getOverview(normalizePhone(user.phone));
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
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "INVALID_ACTION" }, {
      status: 400,
    });
  }

  const action = parsed.data;
  // Demo-store records are owned by the phone-matched patient; every action
  // below is scoped to that patient so patients cannot touch each other's
  // messages, invoices or settings.
  const owner = normalizePhone(user.phone)
    ? (await db.panelPatient.findMany({ select: { id: true, phone: true } }))
        .find((p) => normalizePhone(p.phone) === normalizePhone(user.phone)) ??
      null
    : null;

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
      if (!owner) {
        return NextResponse.json(
          { ok: false, error: "MESSAGE_NOT_FOUND" },
          { status: 404 }
        );
      }
      const result = await db.panelMessage.updateMany({
        where: { id: action.id, patientId: owner.id },
        data: { isRead: true },
      });
      if (result.count === 0) {
        return NextResponse.json(
          { ok: false, error: "MESSAGE_NOT_FOUND" },
          { status: 404 }
        );
      }
      break;
    }
    case "invoice.pay": {
      // Marking an invoice "paid" without a real payment gateway must stay a
      // sandbox-only simulation; production keeps unpaid until a payment
      // provider confirms the transaction.
      if (!PAYMENTS_SANDBOX) {
        return NextResponse.json(
          { ok: false, error: "PAYMENTS_DISABLED" },
          { status: 409 }
        );
      }
      if (!owner) {
        return NextResponse.json(
          { ok: false, error: "INVOICE_NOT_PAYABLE" },
          { status: 409 }
        );
      }
      const result = await db.panelInvoice.updateMany({
        where: { id: action.id, patientId: owner.id, status: "unpaid" },
        data: { status: "paid", paidAt: new Date() },
      });
      if (result.count === 0) {
        return NextResponse.json(
          { ok: false, error: "INVOICE_NOT_PAYABLE" },
          { status: 409 }
        );
      }
      break;
    }
    case "settings.update": {
      if (!owner) {
        return NextResponse.json(
          { ok: false, error: "PANEL_NOT_SEEDED" },
          { status: 404 }
        );
      }
      await db.panelSettings.upsert({
        where: { patientId: owner.id },
        create: {
          patientId: owner.id,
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
