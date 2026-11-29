import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import type { PanelOverview } from "@/lib/panel-types";

export const dynamic = "force-dynamic";

/**
 * Patient panel demo endpoint.
 * Serves the seeded demo patient with appointments, invoices, messages,
 * treatment sessions and settings. Actions (read message / pay invoice /
 * update settings) mutate the SQLite store so the panel feels real.
 */

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("message.read"), id: z.string().min(1) }),
  z.object({ type: z.literal("invoice.pay"), id: z.string().min(1) }),
  z.object({
    type: z.literal("settings.update"),
    smsReminder: z.boolean().optional(),
    emailNotices: z.boolean().optional(),
  }),
]);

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
  if (!patient) return null;

  return {
    profile: {
      fullName: patient.fullName,
      phone: patient.phone,
      email: patient.email,
      nationalId: patient.nationalId,
      birthDate: patient.birthDate,
      loyaltyPoints: patient.loyaltyPoints,
    },
    appointments: patient.appointments.map((a) => ({
      id: a.id,
      code: a.code,
      service: a.service,
      doctor: a.doctor,
      startAt: a.startAt.toISOString(),
      durationMin: a.durationMin,
      price: a.price,
      status: a.status as PanelOverview["appointments"][number]["status"],
    })),
    invoices: patient.invoices.map((i) => ({
      id: i.id,
      code: i.code,
      title: i.title,
      amount: i.amount,
      dueAt: i.dueAt ? i.dueAt.toISOString() : null,
      paidAt: i.paidAt ? i.paidAt.toISOString() : null,
      status: i.status as PanelOverview["invoices"][number]["status"],
    })),
    messages: patient.messages.map((m) => ({
      id: m.id,
      subject: m.subject,
      body: m.body,
      sender: m.sender,
      isRead: m.isRead,
      createdAt: m.createdAt.toISOString(),
    })),
    sessions: patient.sessions.map((s) => ({
      id: s.id,
      planTitle: s.planTitle,
      number: s.number,
      title: s.title,
      status: s.status as PanelOverview["sessions"][number]["status"],
      startAt: s.startAt ? s.startAt.toISOString() : null,
      note: s.note,
    })),
    settings: {
      smsReminder: patient.settings?.smsReminder ?? true,
      emailNotices: patient.settings?.emailNotices ?? false,
      darkMode: patient.settings?.darkMode ?? true,
    },
    clinic: {
      phone: "+982191008877",
      emergencyPhone: "+989120000000",
      address: "تهران، الهیه، خیابان میرعماد، پلاک ۱۲، طبقه دوم",
      hours: "شنبه تا پنجشنبه، ۹:۰۰ تا ۲۰:۰۰",
    },
  };
}

export async function GET() {
  const data = await getOverview();
  if (!data) {
    return NextResponse.json(
      { ok: false, error: "PANEL_NOT_SEEDED" },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, data });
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
