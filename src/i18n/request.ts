import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";

/**
 * Stage D-G i18n recovery (Glisse MobileGlass): the GitHub-API branch mirror
 * silently dropped the src/messages/{fa,en,ar}.json updates (same payload
 * class that kept bun.lock and the PNG evidence out of the mirror), leaving
 * t("nav.more") in mobile-glass-chrome.tsx without a catalog entry —
 * MISSING_MESSAGE error and a raw key rendered in the bottom-nav overflow
 * tab.
 *
 * Recovery: tiny `_patches/<locale>.json` files deep-merge over the base
 * catalog here. The patch values are identical to the sandbox commits that
 * added the key, so a future token-powered full-file sync makes the patches
 * merge as a no-op — leaving them in place is safe.
 */
type JsonObject = { [key: string]: unknown };

function deepMerge<T extends JsonObject>(base: T, patch: JsonObject): T {
  const out: JsonObject = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const prev = out[key];
    // Arrays replace WHOLESALE (slide lists, FAQ items, checklist steps…):
    // merging them object-style would spread them into {0:…,1:…} maps and
    // break every .map() consumer. Only PLAIN objects recurse.
    out[key] =
      value !== null &&
      prev !== null &&
      typeof value === "object" &&
      typeof prev === "object" &&
      !Array.isArray(value) &&
      !Array.isArray(prev)
        ? deepMerge(prev as JsonObject, value as JsonObject)
        : value;
  }
  return out as T;
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  // German (2026-12-29 owner round §8) ships its catalog for the public
  // surfaces, auth, booking and panel chrome; any key the German catalog
  // does not cover yet falls back to the ENGLISH message instead of
  // rendering a raw key. Merging the full en.json under every locale is a
  // strict improvement for fa/ar too (a missing key previously rendered
  // the raw key path); complete fa/en/ar catalogs are unaffected.
  const english = (await import(`../messages/en.json`)).default;
  const localized = (await import(`../messages/${locale}.json`)).default;
  const patch = (await import(`../messages/_patches/${locale}.json`)).default;

  return {
    locale,
    messages: deepMerge(deepMerge(english, localized), patch),
  };
});
