export const serviceOptions = [
  "implant",
  "orthodontics",
  "endodontics",
  "cosmetic",
  "pediatric",
  "preventive",
] as const;

export type ServiceKey = (typeof serviceOptions)[number];

export const whyFeatureKeys = [
  "experts",
  "equipment",
  "booking",
  "aftercare",
] as const;

export type WhyFeatureKey = (typeof whyFeatureKeys)[number];

export const patientFeatureKeys = [
  "appointments",
  "records",
  "invoices",
  "messages",
] as const;

export const adminFeatureKeys = [
  "appointments",
  "doctors",
  "services",
  "reports",
] as const;

/** Orchard-style content type categories (labels live in messages: pages.gallery.categories). */
export const galleryCategoryKeys = [
  "cosmetic",
  "orthodontics",
  "implant",
  "restorative",
  // §10 — the owner's clinic portfolio video is a clinic tour, not a
  // treatment case, so it gets its own honest chip.
  "clinic",
] as const;

/** News categories (labels live in messages: pages.news.categories). */
export const newsCategoryKeys = [
  "events",
  "equipment",
  "health",
  "tips",
] as const;

/** Whitelisted lucide icon names for services (mirrors shared/service-icon.tsx). */
export const serviceIconOptions = [
  "Activity",
  "Baby",
  "Gem",
  "HeartPulse",
  "ScanLine",
  "ShieldCheck",
  "Smile",
  "Sparkles",
  "Stethoscope",
  "Syringe",
] as const;

/** Static clinic media library available to the admin content editors. */
export const mediaLibrary = [
  "/images/hero-1.png",
  "/images/hero-2.png",
  "/images/hero-3.png",
  "/images/hero-clinic.png",
  "/images/doctor-1.png",
  "/images/doctor-2.png",
  "/images/doctor-3.png",
  "/images/doctor-4.png",
  "/images/news-1.png",
  "/images/news-2.png",
  "/images/news-3.png",
  "/images/case-before-1.png",
  "/images/case-before-2.png",
  "/images/case-after-1.png",
  "/images/case-after-2.png",
] as const;

export const brand = {
  name: "Banafsheh Dental Clinic",
  domain: "banafshehdentalclinic.ir",
  url: "https://banafshehdentalclinic.ir",
} as const;

/**
 * Canonical clinic contact details (single source of truth).
 * Keep every tel:/mailto:/display usage pointed at these constants;
 * localized display strings live in src/messages/{fa,en,ar}.json (contact.*).
 */
export const clinicContact = {
  phoneE164: "+989154771175",
  phoneDisplay: "0915 477 1175",
  email: "bahar.sepehr98898@gmail.com",
  /** Persian display address (the clinic is in Mashhad, not Tehran).
   *  Owner new round §5/§6 — the OFFICIAL string with the province prefix,
   *  matching the IRIMC work-address records of both doctors. */
  addressFa: "خراسان رضوی، مشهد، منطقه فرامرز عباسی، بین مهدی و سمانه، پلاک ۲۰۳",
  /** Neshan/Balad search query — the official Persian address finds the
   *  clinic reliably on Iranian map search; Latin guesses do not. Kept for
   *  copy-to-clipboard style consumers; the DEEP LINKS below switched to
   *  coordinate URLs (owner round §4/§5 — search landed on the wrong pin). */
  mapsQuery: "خراسان رضوی، مشهد، منطقه فرامرز عباسی، بین مهدی و سمانه، پلاک ۲۰۳",
  /**
   * Hotfix round §1 — clinic coordinates, owner-supplied EXACT values
   * (lat 36.325040705039186, lng 59.55613415823595); the footer map proxy
   * serves from these constants and the pin must sit on this point.
   */
  lat: 36.325040705039186,
  lng: 59.55613415823595,
  /**
   * Owner round (2026-12-29) — the navigation deep link is the owner's
   * EXACT Neshan short link (owner-provided, verbatim): every Neshan
   * navigation surface (footer, contact page, maps route CTA) must open
   * THIS URL and nothing else. The in-page /api/map/static pin still uses
   * the exact coordinates below; Balad may remain as a secondary link.
   */
  /**
   * Owner round (2026-12-30 §4) — non-fa locales open GOOGLE Maps at the
   * exact clinic coordinates (stable directions URL format); fa keeps the
   * owner's exact Neshan short link. Balad stays the secondary everywhere.
   */
  googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=36.325040705039186,59.55613415823595`,
  neshanMapsUrl: `https://nshn.ir/bf_b1MT3PJGo--`,
  baladMapsUrl: `https://balad.ir/36.325040705039186,59.55613415823595`,
  /**
   * Owner round §15 — the two doctors' contact e-mails (owner-supplied),
   * shown on the doctor DETAIL pages next to the phone row as a mailto
   * link + readable text. Keyed by doctor slug; doctors without an entry
   * simply render no e-mail row (nothing invented).
   */
  doctorEmails: {
    "bahareh-yaloodbardan": "bahareh.yalood@gmail.com",
    "banafsheh-yaloodbardan": "banafshehyalooddbardan@gmail.com",
  } as Record<string, string>,
  /**
   * Owner round §14 — the clinic's OFFICIAL Instagram, linked from the footer
   * contact column and the contact page socials (the old placeholder pointed
   * at instagram.com root).
   */
  instagramUrl: "https://www.instagram.com/banafshehdentalclinic",
  /** Opening hours (display string, fa). */
  hoursFa: "شنبه تا پنجشنبه، ۹:۰۰ تا ۲۱:۰۰",
} as const;
