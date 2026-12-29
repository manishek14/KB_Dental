import { defineRouting } from "next-intl/routing";

/**
 * Banafsheh Dental Clinic i18n routing configuration.
 * Locales: fa (default, RTL), en (LTR), ar (RTL), de (LTR).
 */
export const routing = defineRouting({
  locales: ["fa", "en", "ar", "de"],
  defaultLocale: "fa",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];

export const rtlLocales: readonly Locale[] = ["fa", "ar"];

export function getDirection(locale: string): "rtl" | "ltr" {
  return rtlLocales.includes(locale as Locale) ? "rtl" : "ltr";
}

export const localeNames: Record<Locale, string> = {
  fa: "فارسی",
  en: "English",
  ar: "العربية",
  de: "Deutsch",
};
