import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { localeAlternates } from "@/lib/utils/site-url";
import { db, dbReadSafe } from "@/lib/db";
import { contentGallery } from "@/db/schema";
import { pickLocalized } from "@/lib/utils/localize";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { Reveal } from "@/components/home/reveal";
import { GalleryGrid, type GalleryItemView } from "@/components/pages/gallery-grid";

export const dynamic = "force-dynamic";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.gallery" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/gallery"),
  };
}

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.gallery" });

  // FAIL-SOFT: a degraded content store must not 500 the gallery —
  // empty rows render the existing empty state instead.
  const rows = await dbReadSafe(
    () =>
      db
        .select()
        .from(contentGallery)
        .where(eq(contentGallery.published, true))
        .orderBy(asc(contentGallery.order)),
    []
  );

  const items: GalleryItemView[] = rows.map((row) => ({
    id: row.id,
    title: pickLocalized(row, "title", locale),
    description: pickLocalized(row, "desc", locale),
    categoryKey: row.categoryKey,
    image: row.image,
    // Owner round 7 §7/§10 — media mode fields for the public grid.
    beforeImage: row.beforeImage || undefined,
    afterImage: row.afterImage || undefined,
    isVideo: row.isVideo,
    videoUrl: row.isVideo && row.videoUrl ? row.videoUrl : undefined,
  }));

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <GalleryGrid items={items} />
          </Reveal>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
