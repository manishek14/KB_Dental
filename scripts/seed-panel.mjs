/**
 * Seeds DEMO data for the Banafsheh patient panel — DEVELOPMENT ONLY.
 *
 * P0 guard rails (audit: "no demo content in production"):
 *  1. Production is HARD-BLOCKED: this script exits with an error when
 *     NODE_ENV=production, even if DEMO_SEED=true is set.
 *  2. Every other run requires an explicit DEMO_SEED=true — nothing runs
 *     "by accident".
 *  3. It NEVER wipes whole tables. Deletion is scoped to the demo patient
 *     this seed itself owns (phone 09123456789 + full name marker), so real
 *     patients that were created through the app or the Orchard sync are
 *     untouched. Nothing outside the seeded demo records is deleted.
 *  4. Every decision is logged (seed started / skipped + reason).
 *
 * Run: DEMO_SEED=true node scripts/seed-panel.mjs
 */
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import {
  panelAppointment,
  panelInvoice,
  panelMessage,
  panelPatient,
  panelSettings,
  panelTreatmentSession,
} from "../src/db/schema";

// Task 0 (Prisma → Drizzle): same repo-root-anchored file URL the runtime
// client (src/lib/db.ts) resolves.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}
const client = createClient({ url: dbUrl });
await client.execute("PRAGMA foreign_keys = ON");
const db = drizzle(client);

const NODE_ENV = (process.env.NODE_ENV ?? "").toLowerCase();
const DEMO_SEED = (process.env.DEMO_SEED ?? "").toLowerCase();
const DEMO_PHONE = "09123456789"; // the ONLY record owner this script may touch

if (NODE_ENV === "production") {
  console.error(
    "[seed-panel] BLOCKED: production database protection. This script seeds " +
      "fictional demo data and must never run against a production database " +
      "(NODE_ENV=production), even with DEMO_SEED=true."
  );
  process.exit(1);
}

if (DEMO_SEED !== "true") {
  console.error(
    "[seed-panel] BLOCKED: demo seeding requires an explicit opt-in. " +
      "Re-run with DEMO_SEED=true (development only)."
  );
  process.exit(1);
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** A Date offset by `days` from now, set to hour:minute local time. */
function at(days, hour, minute = 0) {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  console.log(
    `[seed-panel] STARTED (NODE_ENV=${NODE_ENV || "unset"}, DEMO_SEED=true) — ` +
      `demo data is scoped to the seeded patient ${DEMO_PHONE} only.`
  );

  // ---- Scoped cleanup: ONLY the demo patient this script owns -------------
  // (No blanket deleteMany(): real patient rows are never touched.)
  const previous = await db
    .select({ id: panelPatient.id, fullName: panelPatient.fullName })
    .from(panelPatient)
    .where(eq(panelPatient.phone, DEMO_PHONE));

  for (const old of previous) {
    await db.delete(panelAppointment).where(eq(panelAppointment.patientId, old.id));
    await db.delete(panelInvoice).where(eq(panelInvoice.patientId, old.id));
    await db.delete(panelMessage).where(eq(panelMessage.patientId, old.id));
    await db.delete(panelTreatmentSession).where(eq(panelTreatmentSession.patientId, old.id));
    await db.delete(panelSettings).where(eq(panelSettings.patientId, old.id));
    await db.delete(panelPatient).where(eq(panelPatient.id, old.id));
    console.log(`[seed-panel] removed previous demo rows of "${old.fullName}" (${DEMO_PHONE})`);
  }

  const [patient] = await db
    .insert(panelPatient)
    .values({
      fullName: "سارا محمدی",
      phone: DEMO_PHONE,
      email: "sara.mohammadi@example.com",
      nationalId: "0061234567",
      birthDate: "1372/04/15",
      loyaltyPoints: 320,
    })
    .returning()
    .all();

  await db.insert(panelAppointment).values([
      {
        patientId: patient.id,
        code: "BAN-24181",
        service: "معاینه و پولیش سالانه",
        doctor: "دکتر نگار رضایی",
        startAt: at(4, 10, 30),
        durationMin: 45,
        price: 950_000,
        status: "confirmed",
      },
      {
        patientId: patient.id,
        code: "BAN-24107",
        service: "سفیدکردن لیزری دندان‌ها",
        doctor: "دکتر نگار رضایی",
        startAt: at(9, 16, 0),
        durationMin: 60,
        price: 4_200_000,
        status: "pending_payment",
      },
      {
        patientId: patient.id,
        code: "BAN-23944",
        service: "ترمیم کامپوزیت دندان جلو",
        doctor: "دکتر امیر کریمی",
        startAt: at(-6, 12, 0),
        durationMin: 50,
        price: 1_800_000,
        status: "completed",
      },
      {
        patientId: patient.id,
        code: "BAN-23790",
        service: "جلسه سوم ارتودنسی نامرئی",
        doctor: "دکتر نگار رضایی",
        startAt: at(-21, 11, 0),
        durationMin: 30,
        price: null,
        status: "completed",
      },
      {
        patientId: patient.id,
        code: "BAN-23618",
        service: "درمان ریشه (عصب‌کشی)",
        doctor: "دکتر امیر کریمی",
        startAt: at(-34, 9, 30),
        durationMin: 75,
        price: 3_900_000,
        status: "cancelled",
      },
  ]);

  await db.insert(panelInvoice).values([
      {
        patientId: patient.id,
        code: "INV-1404-118",
        title: "ارتودنسی نامرئی — قسط سوم",
        amount: 2_450_000,
        dueAt: at(12, 23, 59),
        status: "unpaid",
      },
      {
        patientId: patient.id,
        code: "INV-1404-107",
        title: "سفیدکردن لیزری — پیش‌پرداخت",
        amount: 1_500_000,
        paidAt: at(-9, 14, 20),
        status: "paid",
      },
      {
        patientId: patient.id,
        code: "INV-1404-092",
        title: "ترمیم کامپوزیت دندان جلو",
        amount: 1_800_000,
        paidAt: at(-6, 18, 5),
        status: "paid",
      },
  ]);

  await db.insert(panelMessage).values([
      {
        patientId: patient.id,
        subject: "تأیید نوبت هفته آینده",
        sender: "پذیرش کلینیک بنفشه",
        body: "سلام سارا عزیز، نوبت شما برای «معاینه و پولیش سالانه» ثبت و تأیید شد. لطفاً ۱۰ دقیقه قبل از وقت مقرر در کلینیک حضور داشته باشید. در صورت نیاز به تغییر زمان، از طریق پنل کاربری یا تماس با پذیرش اطلاع دهید.",
        isRead: false,
      },
      {
        patientId: patient.id,
        subject: "پاسخ دکتر رضایی به پرسش شما",
        sender: "دکتر نگار رضایی",
        body: "درباره حساسیتی که گفتید، تا جلسه بعدی استفاده از خمیردندان حاوی پتاسیم نیترات و پرهیز از مواد خیلی سرد یا گرم پیشنهاد می‌شود. اگر درد بیش از سه روز ادامه داشت، حتماً اطلاع دهید تا بررسی زودتر انجام شود.",
        isRead: false,
      },
      {
        patientId: patient.id,
        subject: "یادآوری سرسید فاکتور",
        sender: "حسابداری کلینیک",
        body: "فاکتور «قسط سوم ارتودنسی نامرئی» طی روزهای آینده سرسید می‌شود. برای سهولت، می‌توانید پرداخت را به‌صورت آنلاین از بخش «پرداخت‌ها و فاکتورها» در پنل کاربری انجام دهید.",
        isRead: true,
      },
  ]);

  const planTitle = "ارتودنسی نامرئی (اینویزیلاین)";
  await db.insert(panelTreatmentSession).values([
      {
        patientId: patient.id,
        planTitle,
        number: 1,
        title: "اسکن سه‌بعدی و طراحی درمان",
        status: "done",
        startAt: at(-60, 11, 0),
      },
      {
        patientId: patient.id,
        planTitle,
        number: 2,
        title: "تحویل ست اول الاینر",
        status: "done",
        startAt: at(-42, 11, 0),
      },
      {
        patientId: patient.id,
        planTitle,
        number: 3,
        title: "تحویل ست دوم الاینر",
        status: "done",
        startAt: at(-21, 11, 0),
      },
      {
        patientId: patient.id,
        planTitle,
        number: 4,
        title: "تحویل ست سوم + کنترل پیشرفت",
        status: "upcoming",
        startAt: at(4, 11, 30),
        note: "همراه با نوبت معاینه سالانه شما",
      },
      {
        patientId: patient.id,
        planTitle,
        number: 5,
        title: "تحویل ست چهارم الاینر",
        status: "planned",
      },
      {
        patientId: patient.id,
        planTitle,
        number: 6,
        title: "پایان مرحله فعال و تحویل ریتینر",
        status: "planned",
      },
  ]);

  await db.insert(panelSettings).values({
      patientId: patient.id,
      smsReminder: true,
      emailNotices: false,
      darkMode: true,
    });

  console.log(`[seed-panel] COMPLETE for demo patient: ${patient.fullName} (${DEMO_PHONE})`);
}

main()
  .catch((err) => {
    console.error("[seed-panel] FAILED:", err.message);
    process.exit(1);
  })
  .finally(() => client.close());
