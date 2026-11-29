/**
 * Seeds demo data for the Banafsheh patient panel.
 * Run: bun scripts/seed-panel.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** A Date offset by `days` from now, set to hour:minute local time. */
function at(days: number, hour: number, minute = 0): Date {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  // Clear previous panel data (panel tables are exclusively demo-owned).
  await db.panelAppointment.deleteMany();
  await db.panelInvoice.deleteMany();
  await db.panelMessage.deleteMany();
  await db.panelTreatmentSession.deleteMany();
  await db.panelSettings.deleteMany();
  await db.panelPatient.deleteMany();

  const patient = await db.panelPatient.create({
    data: {
      fullName: "سارا محمدی",
      phone: "09123456789",
      email: "sara.mohammadi@example.com",
      nationalId: "0061234567",
      birthDate: "1372/04/15",
      loyaltyPoints: 320,
    },
  });

  await db.panelAppointment.createMany({
    data: [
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
    ],
  });

  await db.panelInvoice.createMany({
    data: [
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
    ],
  });

  await db.panelMessage.createMany({
    data: [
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
    ],
  });

  const planTitle = "ارتودنسی نامرئی (اینویزیلاین)";
  await db.panelTreatmentSession.createMany({
    data: [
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
    ],
  });

  await db.panelSettings.create({
    data: {
      patientId: patient.id,
      smsReminder: true,
      emailNotices: false,
      darkMode: true,
    },
  });

  console.log("Panel seed complete for patient:", patient.fullName);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
