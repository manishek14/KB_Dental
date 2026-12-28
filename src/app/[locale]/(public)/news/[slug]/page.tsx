import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, dbReadSafe } from "@/lib/db";
import { contentArticle } from "@/db/schema";
import { formatDate } from "@/lib/utils/format-date";
import { pickLocalized } from "@/lib/utils/localize";
import { CtaBand } from "@/components/pages/cta-band";
import { NewsGallerySlider } from "@/components/pages/news-gallery-slider";
import { Reveal } from "@/components/home/reveal";

export const dynamic = "force-dynamic";

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.news" });
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  // FAIL-SOFT: a degraded content store must not throw past this boundary —
  // a failed read resolves to null and the existing notFound() path renders.
  const article = await dbReadSafe(
    () =>
      db
        .select()
        .from(contentArticle)
        .where(eq(contentArticle.slug, slug))
        .get(),
    null
  );

  if (!article || !article.published) {
    notFound();
  }

  const title = pickLocalized(article, "title", locale);
  const excerpt = pickLocalized(article, "excerpt", locale);
  const body = pickLocalized(article, "body", locale);
  const paragraphs = body.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  // Owner round §6 — ordered media gallery (JSON array, first = cover).
  // Falls back to the legacy single image column for older rows.
  const orderedImages: string[] = (() => {
    try {
      const parsed: unknown = JSON.parse(article.imagesJson ?? "");
      if (Array.isArray(parsed)) {
        const urls = parsed.filter(
          (x): x is string => typeof x === "string" && x.length > 0
        );
        if (urls.length) return urls;
      }
    } catch {
      // malformed/absent JSON — legacy single image below
    }
    return [article.image];
  })();
  const galleryImages = orderedImages.slice(1);

  const related = (
    await dbReadSafe(
      () =>
        db
          .select()
          .from(contentArticle)
          .where(
            and(
              eq(contentArticle.published, true),
              ne(contentArticle.id, article.id)
            )
          )
          .orderBy(desc(contentArticle.publishedAt))
          .limit(3),
      []
    )
  ).map((item) => ({
    id: item.id,
    slug: item.slug,
    title: pickLocalized(item, "title", locale),
    image: item.image,
    dateLabel: formatDate(item.publishedAt, locale),
  }));

  return (
    <>
      {/* Article header */}
      <section className="relative overflow-hidden bg-primary-dark pb-16 pt-32 sm:pb-20 sm:pt-40">
        <div
          aria-hidden="true"
          className="pattern-dots absolute inset-0 opacity-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 start-1/3 size-96 rounded-full bg-gold/10 blur-3xl"
        />
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6">
          <Link
            href="/news"
            className="animate-fade-up mb-8 inline-flex items-center gap-2 text-sm font-semibold text-white/70 transition-colors duration-300 ease-smooth hover:text-gold"
          >
            <BackIcon className="size-4" aria-hidden="true" />
            {t("back")}
          </Link>
          <div className="animate-fade-up-delay-1 flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-[11px] font-semibold text-gold">
              {t(`categories.${article.categoryKey}`)}
            </span>
            <span className="text-xs text-white/60">
              {t("dateLabel")}: {formatDate(article.publishedAt, locale)}
            </span>
          </div>
          <h1 className="animate-fade-up-delay-1 mt-5 text-3xl font-black leading-snug text-white sm:text-4xl">
            {title}
          </h1>
          <p className="animate-fade-up-delay-2 mt-5 text-base leading-relaxed text-white/70 sm:text-lg">
            {excerpt}
          </p>
        </div>
      </section>

      {/* Body */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="relative aspect-[16/8] overflow-hidden rounded-card shadow-card">
              <Image
                src={orderedImages[0]}
                alt={title}
                fill
                sizes="(max-width: 768px) 100vw, 48rem"
                className="object-cover"
                priority
              />
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div className="mt-10 flex flex-col gap-6">
              {paragraphs.map((paragraph, i) => (
                <p
                  key={i}
                  className="leading-8 text-foreground/85 sm:text-[1.05rem]"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </Reveal>
          {/* Owner §6 — the remaining ordered images render as a glass
              slider under the article body (cover stays in the hero). */}
          {galleryImages.length > 0 && (
            <Reveal delay={160} className="mt-10">
              <NewsGallerySlider images={galleryImages} title={title} />
            </Reveal>
          )}
        </div>
      </section>

      {/* Related posts */}
      {related.length > 0 ? (
        <section className="bg-card/30 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="mb-10 text-2xl font-black sm:text-3xl">
              {t("related")}
            </h2>
            <div className="grid gap-6 sm:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.id}
                  href={`/news/${item.slug}`}
                  className="group overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1.5 hover:border-gold/50 hover:shadow-gold"
                >
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-col gap-2 p-5">
                    <span className="text-xs text-muted-foreground">
                      {item.dateLabel}
                    </span>
                    <h3 className="line-clamp-2 font-bold leading-snug transition-colors duration-300 ease-smooth group-hover:text-gold">
                      {item.title}
                    </h3>
                    <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-gold transition-[gap] duration-300 ease-smooth group-hover:gap-2.5">
                      {t("readMore")}
                      <ForwardIcon className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <CtaBand />
    </>
  );
}
