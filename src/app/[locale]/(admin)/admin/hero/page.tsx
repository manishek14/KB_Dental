import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { HeroSlidesManager } from "@/components/admin/hero-slides-manager";

export const dynamic = "force-dynamic";

/**
 * Owner round §8 — Hero Slider CMS admin page. The home hero reads the
 * published rows managed here; an empty store falls back to the i18n copy.
 */
export default async function AdminHeroPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.hero" });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <HeroSlidesManager />
    </>
  );
}
