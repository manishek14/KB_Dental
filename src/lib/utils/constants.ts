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
   *  clinic reliably on Iranian map search; Latin guesses do not. */
  mapsQuery: "خراسان رضوی، مشهد، منطقه فرامرز عباسی، بین مهدی و سمانه، پلاک ۲۰۳",
  /**
   * Hotfix round §1 — clinic coordinates, owner-supplied EXACT values
   * (lat 36.325040705039186, lng 59.55613415823595); the footer map proxy
   * serves from these constants and the pin must sit on this point. Deep
   * links keep searching the official Persian address (mapsQuery above).
   */
  lat: 36.325040705039186,
  lng: 59.55613415823595,
  /** Opening hours (display string, fa). */
  hoursFa: "شنبه تا پنجشنبه، ۹:۰۰ تا ۲۱:۰۰",
} as const;
