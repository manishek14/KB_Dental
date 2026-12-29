/**
 * Canonical deployment URL for SEO metadata.
 *
 * Strategy: canonical/hreflang must point at the host that ACTUALLY serves
 * this deployment — never at a domain that doesn't resolve to this content
 * (that reads as a broken/duplicated signal to search engines).
 *
 *   1. NEXT_PUBLIC_SITE_URL / SITE_URL  — explicit override (set this when
 *      the clinic's own domain, e.g. https://banafshehdentalclinic.ir,
 *      becomes the real production host);
 *   2. otherwise the current z.ai production deployment host.
 */
export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.SITE_URL ??
    "https://banafsheh-dental-5ndb.zai-ai.site";
  return raw.replace(/\/+$/, "");
}

/**
 * Locale-aware canonical + hreflang set for Next.js `alternates`.
 *
 * Every public page passes its own path so NO page ever inherits a
 * bare-root canonical (all-pages-same-canonical is a broken signal):
 *   localeAlternates(locale)            -> /fa            (locale root)
 *   localeAlternates(locale, "/services") -> /fa/services
 * Relative values resolve against metadataBase = getSiteUrl().
 */
export function localeAlternates(locale: string, path = "") {
  const base = `/${locale}${path}`;
  return {
    canonical: base,
    languages: {
      fa: `/fa${path}`,
      en: `/en${path}`,
      ar: `/ar${path}`,
      de: `/de${path}`,
      // Non-matching-language visitors: Persian is the clinic default.
      "x-default": `/fa${path}`,
    },
  };
}
