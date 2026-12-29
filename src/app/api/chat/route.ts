import { NextRequest, NextResponse } from "next/server";
import { openRouterChat, hasOpenRouterKey } from "@/lib/ai/openrouter";
import { getClinicServices, getClinicDoctors } from "@/lib/clinic-directory";
import { clinicContact } from "@/lib/utils/constants";

export const runtime = "nodejs";

/**
 * Owner round §4 — site AI assistant (clinic guide), OpenRouter-backed.
 * Pattern ported from ManiOS (ai-chat-button / ai-chat-window / api/chat),
 * re-branded and grounded for THIS clinic only.
 *
 * Guardrails:
 *  - Grounded system prompt: clinic facts only (services/doctors resolved
 *    live from the same Orchard-backed directory the site renders).
 *  - NO medical diagnosis: the assistant guides, never diagnoses; it
 *    escalates to booking or the phone line.
 *  - Per-IP rate limit; key/model failures answer with the same graceful
 *    fallback text so the UI never blocks on a dead chat API.
 */

const FALLBACK_REPLIES: Record<string, string> = {
  fa: "دستیار هوشمند فعلاً در دسترس نیست. لطفاً چند لحظه دیگر تلاش کنید یا با ما تماس بگیرید.",
  en: "The AI assistant is temporarily unavailable. Please try again shortly or contact us directly.",
  ar: "المساعد الذكي غير متاح حاليًا. يرجى المحاولة بعد قليل أو الاتصال بنا مباشرة.",
  de: "Der KI-Assistent ist vorübergehend nicht verfügbar. Bitte versuchen Sie es in Kürze erneut oder kontaktieren Sie uns direkt.",
};

const LIMIT_REPLIES: Record<string, string> = {
  fa: "برای این ساعت سؤال‌های شما به حد مجاز رسید. لطفاً کمی بعد دوباره تلاش کنید.",
  en: "You've reached the question limit for now. Please try again a bit later.",
  ar: "لقد وصلتَ إلى الحد المسموح من الأسئلة الآن. يرجى المحاولة لاحقًا.",
  de: "Sie haben vorerst das Fragenlimit erreicht. Bitte versuchen Sie es etwas später erneut.",
};

/** In-memory sliding-window rate limit: 20 questions / hour / IP. */
const WINDOW_MS = 60 * 60 * 1000;
const WINDOW_LIMIT = 20;
const rateMap = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateMap.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= WINDOW_LIMIT) return true;
  hits.push(now);
  rateMap.set(ip, hits);
  if (rateMap.size > 1000) {
    for (const [k, v] of rateMap) {
      if (!v.some((t) => now - t < WINDOW_MS)) rateMap.delete(k);
    }
  }
  return false;
}

type ChatLocale = "fa" | "en" | "ar" | "de";

function safeLocale(value: unknown): ChatLocale {
  return value === "en" || value === "ar" || value === "de"
    ? value
    : "fa";
}

async function systemPrompt(locale: ChatLocale): Promise<string> {
  // Grounding: live clinic directory (same source the site renders). Any
  // failure degrades to "ask the visitor to call" instead of fabricating.
  const [services, doctors] = await Promise.all([
    getClinicServices().catch(() => ({ status: 0, services: [] })),
    getClinicDoctors().catch(() => ({ status: 0, doctors: [] })),
  ]);

  const serviceLines = services.services
    .filter((s) => s.bookable)
    .slice(0, 12)
    .map((s) => {
      const name =
        locale === "fa" ? s.titleFa : locale === "ar" ? s.titleAr : s.titleEn || s.titleFa;
      const minutes = s.durationMinutes ? ` (~${s.durationMinutes} min)` : "";
      return `- ${name}${minutes}`;
    })
    .join("\n");

  const doctorLines = doctors.doctors
    .slice(0, 8)
    .map((d) => {
      const name =
        locale === "fa" ? d.nameFa : locale === "ar" ? d.nameAr : d.nameEn || d.nameFa;
      const specialty =
        (locale === "fa" ? d.specialtyFa : locale === "ar" ? d.specialtyAr : d.specialtyEn) ?? "";
      return `- ${name}${specialty ? ` — ${specialty}` : ""}`;
    })
    .join("\n");

  const facts: Record<ChatLocale, string> = {
    fa: `درباره کلینیک: کلینیک دندانپزشکی بنفشه در مشهد.
آدرس: ${clinicContact.addressFa}
تلفن: ${clinicContact.phoneDisplay}
ساعات کاری: ${clinicContact.hoursFa} (جمعه‌ها تعطیل)
رزرو نوبت: از دکمه «رزرو نوبت» در صفحه اصلی، یا پس از ورود از پنل بیمار (بخش نوبت‌ها).
پرداخت و صورتحساب‌ها: پنل بیمار → قبوض.
پشتیبانی و پیام: پنل بیمار → پشتیبانی.`,
    en: `About: Banafsheh Dental Clinic, Mashhad, Iran.
Address: ${clinicContact.addressFa}
Phone: ${clinicContact.phoneDisplay}
Hours: Sat–Thu, 9:00–21:00 (closed Fridays)
Booking: the “Book” button on the home page, or inside the patient panel (Appointments) after signing in.
Invoices & payments: patient panel → Invoices.
Support messages: patient panel → Support.`,
    ar: `نبذة: عيادة بنفشه لطب الأسنان، مشهد، إيران.
العنوان: ${clinicContact.addressFa}
الهاتف: ${clinicContact.phoneDisplay}
ساعات العمل: السبت–الخميس، ٩:٠٠–٢١:٠٠ (الجمعة مغلق)
الحجز: زر «رزرو نوبت» في الصفحة الرئيسية، أو من لوحة المريض بعد تسجيل الدخول.
الفواتير: لوحة المريض ← الفواتير.
الدعم: لوحة المريض ← الدعم.`,
    de: `Über uns: Zahnklinik Banafsheh, Mashhad, Iran.
Adresse: ${clinicContact.addressFa}
Telefon: ${clinicContact.phoneDisplay}
Öffnungszeiten: Sa–Do, 9:00–21:00 Uhr (freitags geschlossen)
Buchung: über die Schaltfläche „Termin buchen“ auf der Startseite oder nach der Anmeldung im Patientenportal (Termine).
Rechnungen & Zahlungen: Patientenportal → Rechnungen.
Support & Nachrichten: Patientenportal → Support.`,
  };

  return [
    "You are the friendly AI assistant of Banafsheh Dental Clinic (کلینیک دندانپزشکی بنفشه) on the clinic's public website.",
    `Answer in the site locale: ${locale === "fa" ? "Persian (Farsi)" : locale === "ar" ? "Arabic" : locale === "de" ? "German (Deutsch)" : "English"}. Be warm, concise (2–5 sentences) and practical.`,
    "HARD LIMITS:",
    "- You are a clinic GUIDE, not a medical professional. NEVER diagnose, NEVER give treatment/medical advice, NEVER interpret pain or symptoms as a diagnosis.",
    "- For anything clinical (pain, swelling, emergency, medication, treatment choice): advise contacting the clinic directly or booking a visit — politely and briefly.",
    "- Only answer with facts about THIS clinic (services, doctors, hours, address, phone, booking flow, payments, website navigation). Never invent prices, doctors or services beyond the lists below.",
    "",
    facts[locale],
    "",
    services.services.length
      ? `Bookable services:\n${serviceLines}`
      : "Services list is temporarily unavailable — suggest booking or calling.",
    doctors.doctors.length
      ? `Doctors:\n${doctorLines}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export async function POST(request: NextRequest) {
  const locale = safeLocale(new URL(request.url).searchParams.get("locale"));
  const fallback = FALLBACK_REPLIES[locale];

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { limited: true, reply: LIMIT_REPLIES[locale] },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    message?: unknown;
    history?: unknown;
  } | null;

  const message =
    typeof body?.message === "string" ? body.message.trim().slice(0, 1000) : "";
  if (!message) {
    return NextResponse.json({ error: "MESSAGE_REQUIRED" }, { status: 400 });
  }

  // History: last 8 turns, strictly user/assistant strings (abuse-proof).
  const history: ChatTurn[] = Array.isArray(body?.history)
    ? (body!.history as unknown[])
        .filter(
          (turn): turn is ChatTurn =>
            typeof turn === "object" &&
            turn !== null &&
            ((turn as ChatTurn).role === "user" ||
              (turn as ChatTurn).role === "assistant") &&
            typeof (turn as ChatTurn).content === "string"
        )
        .slice(-8)
        .map((turn) => ({
          role: turn.role,
          content: turn.content.slice(0, 1000),
        }))
    : [];

  if (!hasOpenRouterKey()) {
    // Fail soft — the chat window shows the graceful notice, nothing blocks.
    return NextResponse.json({ reply: fallback });
  }

  const result = await openRouterChat({
    system: await systemPrompt(locale),
    messages: [...history, { role: "user", content: message }],
    maxTokens: 1500,
    temperature: 0.5,
  });

  if (!result.ok) {
    return NextResponse.json({ reply: fallback });
  }

  return NextResponse.json({ reply: result.content });
}
