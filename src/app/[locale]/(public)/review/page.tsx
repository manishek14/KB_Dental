import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReviewTokenErrorCard } from "@/components/pages/review-token-error";

// Owner §4 — the bare /review path carries no token by definition; nothing
// to cache or prerender.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.review" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Owner round §4 — /review without a token (or with a lost/garbled link):
 * the same glass error-card treatment as an invalid token, with a link back
 * home. Real review links always arrive from the discharge SMS as
 * /review/<token>.
 */
export default async function ReviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.review" });
  return (
    <ReviewTokenErrorCard
      message={t("invalidToken")}
      backLabel={t("backHome")}
    />
  );
}
