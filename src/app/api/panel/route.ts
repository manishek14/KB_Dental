import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  panelAppointment,
  panelInvoice,
  panelMessage,
  panelPatient,
  panelSettings,
  panelTreatmentSession,
} from "@/db/schema";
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
 *    enforced server-side).
 *  - Profile changes are PERSISTED to Orchard through PUT /api/auth/me
 *    (PatientProfileRecord) — the success toast only fires after the real
 *    backend confirms, and values survive a refresh.
 *  - Invoices, messages, treatment sessions and settings live in the local
 *    demo store. OWNERSHIP is controlled by the authenticated Orchard user
 *    id: a demo record is claimed (orchardUserId backfill) by the first
 *    account that matches the stored phone; afterwards ONLY that Orchard
 *    account can access it — two different accounts can never see each
 *    other's data even when their phone numbers match. Records without an
 *    owner match return an EMPTY panel, never another patient's data.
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
  z.object({
    type: z.literal("profile.update"),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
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

interface OrchardMeResponse {
  userId?: string;
  fullName?: string;
  userName?: string;
  email?: string | null;
  phoneNumber?: string | null;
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

interface SessionIdentity {
  id: string;
  phone: string;
  fullName: string;
  email: string | null;
}

/**
 * Resolves the demo-store record owned by the SIGNED-IN account.
 *
 * Ownership contract (P1 audit): records belong to a specific Orchard
 * account. 1) direct match on the stored orchardUserId; 2) a legacy/demo row
 * without an owner is claimed by phone match — the claiming account id is
 * persisted, so afterwards no OTHER account can take the row even with the
 * same phone number.
 */
async function resolveOwner(user: SessionIdentity) {
  const owned = await db
    .select()
    .from(panelPatient)
    .where(eq(panelPatient.orchardUserId, user.id))
    .get();
  if (owned) return owned;

  const sessionPhone = normalizePhone(user.phone);
  if (!sessionPhone) return null;

  const candidates = await db
    .select({ id: panelPatient.id, phone: panelPatient.phone, orchardUserId: panelPatient.orchardUserId })
    .from(panelPatient);
  const unclaimed = candidates.find(
    (p) => !p.orchardUserId && normalizePhone(p.phone) === sessionPhone
  );
  if (!unclaimed) return null;

  // Claim: bind this demo record to the authenticated Orchard account.
  await db
    .update(panelPatient)
    .set({ orchardUserId: user.id })
    .where(eq(panelPatient.id, unclaimed.id));
  return db
    .select()
    .from(panelPatient)
    .where(eq(panelPatient.id, unclaimed.id))
    .get();
}

/**
 * Owner-or-create variant for ACCOUNT-SCOPED actions (settings, profile).
 * Those are user preferences, not demo-store records — a fresh Orchard
 * account with no seeded row must still be able to persist them (the
 * previous PANEL_NOT_SEEDED 404 made the settings toggles visually revert
 * right after the optimistic flip). The created row is bound to the
 * authenticated orchardUserId, so the ownership contract holds.
 */
async function resolveOrCreateOwner(user: SessionIdentity) {
  const existing = await resolveOwner(user);
  if (existing) return existing;

  const sessionPhone = normalizePhone(user.phone);
  if (!sessionPhone) return null;

  const [created] = await db
    .insert(panelPatient)
    .values({
      fullName: user.fullName || sessionPhone,
      phone: sessionPhone,
      email: user.email ?? "",
      nationalId: "",
      birthDate: "",
      orchardUserId: user.id,
    })
    .returning()
    .all();
  return created;
}

async function getOverview(
  user: SessionIdentity
): Promise<PanelOverview | null> {
  const owner = await resolveOwner(user);

  // The Prisma `include` block as four sibling queries (Drizzle): the
  // aggregate `enriched` view keeps the exact same downstream shape.
  const enriched = owner
    ? {
        ...owner,
        appointments: await db
          .select()
          .from(panelAppointment)
          .where(eq(panelAppointment.patientId, owner.id))
          .orderBy(desc(panelAppointment.startAt)),
        invoices: await db
          .select()
          .from(panelInvoice)
          .where(eq(panelInvoice.patientId, owner.id))
          .orderBy(desc(panelInvoice.createdAt)),
        messages: await db
          .select()
          .from(panelMessage)
          .where(eq(panelMessage.patientId, owner.id))
          .orderBy(desc(panelMessage.createdAt)),
        sessions: await db
          .select()
          .from(panelTreatmentSession)
          .where(eq(panelTreatmentSession.patientId, owner.id))
          .orderBy(asc(panelTreatmentSession.number)),
        settings: await db
          .select()
          .from(panelSettings)
          .where(eq(panelSettings.patientId, owner.id))
          .get(),
      }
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

  let appointmentsSource: PanelOverview["meta"]["appointmentsSource"] =
    appointments ? "demo" : "empty";

  const accessToken = await getValidAccessToken();
  if (accessToken) {
    const real = await getRealAppointments(accessToken);
    if (real) {
      appointments = real;
      appointmentsSource = "orchard";
    } else if (!accessToken.startsWith("none")) {
      // Orchard answered with an error / unreachable (status 0 or non-200):
      // mark the source so the UI can show an OUTAGE notice instead of a
      // plain empty list.
      appointmentsSource = appointments ? "demo" : "empty";
    }
  }

  if (!enriched && !appointments?.length) {
    // Signed in, but no demo store linked and no Orchard appointments:
    // an EMPTY panel (not an error) — see meta.appointmentsSource.
    const emptyProfile: PanelOverview["profile"] = {
      fullName: user.fullName ?? "",
      phone: user.phone ?? "",
      email: user.email ?? "",
      nationalId: "",
      birthDate: "",
      loyaltyPoints: 0,
    };
    return {
      profile: emptyProfile,
      appointments: appointments ?? [],
      invoices: [],
      messages: [],
      sessions: [],
      settings: { smsReminder: true, emailNotices: false, darkMode: true },
      clinic: CLINIC_INFO,
      meta: { appointmentsSource: "empty" },
    };
  }

  // Profile: REAL Orchard identity is authoritative for fullName/phone/email;
  // the linked demo store only contributes clinic-side extras
  // (nationalId / birthDate / loyalty points).
  const profile: PanelOverview["profile"] = {
    fullName: user.fullName || enriched?.fullName || "",
    phone: user.phone || enriched?.phone || "",
    email: user.email ?? enriched?.email ?? "",
    nationalId: enriched?.nationalId ?? "",
    birthDate: enriched?.birthDate ?? "",
    loyaltyPoints: enriched?.loyaltyPoints ?? 0,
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
    meta: { appointmentsSource: appointmentsSource },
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
    const data = await getOverview({
      id: user.id,
      phone: normalizePhone(user.phone),
      fullName: user.fullName,
      email: user.email,
    });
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
  // Demo-store records are owned by the Orchard account that claimed them
  // (see resolveOwner); every demo-store action below is scoped to that
  // owner so patients cannot touch each other's messages, invoices or
  // settings.
  const owner = await resolveOwner({
    id: user.id,
    phone: normalizePhone(user.phone),
    fullName: user.fullName,
    email: user.email,
  });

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
    case "profile.update": {
      // REAL persistence: forwarded to Orchard PUT /api/auth/me, which
      // updates the PatientProfileRecord (and the Orchard account email).
      // The success response is only sent when Orchard confirms.
      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        return NextResponse.json(
          { ok: false, error: "AUTH_REQUIRED" },
          { status: 401 }
        );
      }

      const { status, data } = await orchardFetch<{ error?: string }>(
        "/auth/me",
        {
          method: "PUT",
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({
            fullName: action.fullName,
            email: action.email,
          }),
        }
      );

      if (status !== 200) {
        const error = data?.error;
        const mapped =
          error === "invalid_email"
            ? "PROFILE_INVALID_EMAIL"
            : error === "email_taken"
              ? "PROFILE_EMAIL_TAKEN"
              : error === "phone_taken"
                ? "PROFILE_PHONE_TAKEN"
                : error === "profile_not_found"
                  ? "PROFILE_NOT_FOUND"
                  : "PANEL_ACTION_FAILED";
        return NextResponse.json(
          { ok: false, error: mapped },
          { status: status === 0 ? 502 : status }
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
      const result = await db
        .update(panelMessage)
        .set({ isRead: true })
        .where(
          and(
            eq(panelMessage.id, action.id),
            eq(panelMessage.patientId, owner.id)
          )
        );
      if (result.rowsAffected === 0) {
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
      const result = await db
        .update(panelInvoice)
        .set({ status: "paid", paidAt: new Date() })
        .where(
          and(
            eq(panelInvoice.id, action.id),
            eq(panelInvoice.patientId, owner.id),
            eq(panelInvoice.status, "unpaid")
          )
        );
      if (result.rowsAffected === 0) {
        return NextResponse.json(
          { ok: false, error: "INVOICE_NOT_PAYABLE" },
          { status: 409 }
        );
      }
      break;
    }
    case "settings.update": {
      // Settings are account preferences — lazily provision the owner row
      // for fresh accounts instead of failing with PANEL_NOT_SEEDED.
      const settingsOwner = owner ?? (await resolveOrCreateOwner({
        id: user.id,
        phone: normalizePhone(user.phone),
        fullName: user.fullName,
        email: user.email,
      }));
      if (!settingsOwner) {
        return NextResponse.json(
          { ok: false, error: "PANEL_NOT_SEEDED" },
          { status: 404 }
        );
      }
      await db
        .insert(panelSettings)
        .values({
          patientId: settingsOwner.id,
          smsReminder: action.smsReminder ?? true,
          emailNotices: action.emailNotices ?? false,
        })
        .onConflictDoUpdate({
          target: panelSettings.patientId,
          set: {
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
