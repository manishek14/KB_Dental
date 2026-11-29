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

export const brand = {
  name: "Banafsheh Dental Clinic",
  domain: "banafshehdentalclinic.ir",
  url: "https://banafshehdentalclinic.ir",
} as const;
