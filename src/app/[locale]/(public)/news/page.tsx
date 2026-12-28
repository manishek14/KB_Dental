import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { desc, eq } from "drizzle-orm";
import { db, dbReadSafe } from "@/lib/db";
import { contentArticle } from "@/db/schema";
import { formatDate } from "@/lib/utils/format-date";
import { pickLocalized } from "@/lib/utils/localize";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { Reveal } from "@/components/home/reveal";
import { NewsGrid, type NewsItemView } from "@/components/pages/news-grid";

export const dynamic = "force-dynamic";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.news" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/news"),
  };
}

export default async function NewsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.news" });
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  // FAIL-SOFT: a degraded content store must never 500 the news listing —
  // empty articles render the existing empty state instead.
  const articles = await dbReadSafe(
    () =>
      db
        .select()
        .from(contentArticle)
        .where(eq(contentArticle.published, true))
        .orderBy(desc(contentArticle.publishedAt)),
    []
  );

  const featured = articles[0];
  const rest = articles.slice(1);

  const items: NewsItemView[] = rest.map((article) => ({
    id: article.id,
    slug: article.slug,
    title: pickLocalized(article, "title", locale),
    excerpt: pickLocalized(article, "excerpt", locale),
    categoryKey: article.categoryKey,
    image: article.image,
    dateLabel: formatDate(article.publishedAt, locale),
  }));

  const featuredView = featured
    ? {
        slug: featured.slug,
        title: pickLocalized(featured, "title", locale),
        excerpt: pickLocalized(featured, "excerpt", locale),
        categoryKey: featured.categoryKey,
        image: featured.image,
        dateLabel: formatDate(featured.publishedAt, locale),
      }
    : null;

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      <section className="py-20 sm:py-24">
        <div className="mx-auto flex max-w-6xl flex-col gap-14 px-4 sm:px-6">
          {/* Featured article */}
          {featuredView ? (
            <Reveal>
              <Link
                href={`/news/${featuredView.slug}`}
                className="group grid overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:border-gold/50 hover:shadow-gold-lg lg:grid-cols-2"
              >
                <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[22rem]">
                  <Image
                    src={featuredView.image}
                    alt={featuredView.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-col justify-center gap-4 p-8 sm:p-10">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full border border-gold bg-gold/15 px-3.5 py-1 text-[11px] font-bold text-gold">
                      {t("featured")}
                    </span>
                    <span className="rounded-full border border-border bg-muted/60 px-3.5 py-1 text-[11px] font-semibold text-muted-foreground">
                      {t(`categories.${featuredView.categoryKey}`)}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black leading-snug transition-colors duration-300 ease-smooth group-hover:text-gold sm:text-3xl">
                    {featuredView.title}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    {featuredView.dateLabel}
                  </span>
                  <p className="leading-relaxed text-muted-foreground">
                    {featuredView.excerpt}
                  </p>
                  <span className="mt-2 inline-flex w-fit items-center gap-2 text-sm font-bold text-gold transition-[gap] duration-300 ease-smooth group-hover:gap-3.5">
                    {t("readMore")}
                    <ForwardIcon className="size-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ) : null}

          {/* Filterable grid */}
          <Reveal delay={120}>
            <NewsGrid items={items} />
          </Reveal>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
