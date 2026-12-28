import Image from "next/image";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { desc, eq } from "drizzle-orm";
import { db, dbReadSafe } from "@/lib/db";
import { contentArticle } from "@/db/schema";
import { pickLocalized } from "@/lib/utils/localize";
import { formatDate } from "@/lib/utils/format-date";

const newsImages = ["/images/news-1.png", "/images/news-2.png", "/images/news-3.png"];

type NewsItem = {
  date: string;
  title: string;
  excerpt: string;
  featured: boolean;
};

/**
 * Homepage news teaser — reads the SAME published articles the /news page
 * and the admin panel manage (single source of truth). Falls back to the
 * localized static copy only when the content store is empty.
 *
 * Phase 19 §12: featured events (admin flag `isFeatured`) surface first so
 * campaigns are guaranteed a homepage slot, then the remaining slots are
 * filled with the latest regular articles. Category labels are a UI-only
 * removal (§12.1) — the stored `categoryKey` data is untouched.
 */
export async function NewsSection() {
  const t = await getTranslations("home.news");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  // Fetch a slightly wider window than the slot count, then rank featured
  // articles ahead of regular ones (both newest-first) and take 3.
  // FAIL-SOFT: a degraded content store must never take the home page down
  // (empty rows -> the localized static fallback items render below).
  const rows = await dbReadSafe(
    () =>
      db
        .select()
        .from(contentArticle)
        .where(eq(contentArticle.published, true))
        .orderBy(desc(contentArticle.publishedAt))
        .limit(8),
    []
  );
  const rankedArticles = [
    ...rows.filter((article) => article.isFeatured),
    ...rows.filter((article) => !article.isFeatured),
  ].slice(0, 3);

  const items: NewsItem[] = rankedArticles.length
    ? rankedArticles.map((article) => ({
        date: formatDate(article.publishedAt, locale),
        title: pickLocalized(article, "title", locale),
        excerpt: pickLocalized(article, "excerpt", locale),
        featured: article.isFeatured,
      }))
    : ((t.raw("items") ?? []) as NewsItem[]).map((item) => ({
        ...item,
        featured: false,
      }));

  return (
    <section
      id="news"
      className="relative scroll-mt-24 bg-card/30 py-20 sm:py-28"
    >
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Badge above the title removed per Phase 19 §12.1 */}
        <Reveal>
          <SectionHeading title={t("title")} subtitle={t("subtitle")} />
        </Reveal>

        <div className="grid gap-6 md:grid-cols-3">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={(i % 3) * 120}>
              <article
                className={cn(
                  "group flex h-full flex-col overflow-hidden rounded-card border bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1",
                  // Phase 19 §12.2 — featured events wear a distinct gold
                  // border with a subtle glow and a faint internal gold
                  // highlight; size/structure stay identical to regular cards.
                  item.featured
                    ? "border-gold shadow-gold ring-1 ring-gold/60 hover:shadow-gold-lg"
                    : "border-border/70 hover:border-gold/40 hover:shadow-gold"
                )}
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src={newsImages[i % newsImages.length]}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-linear-to-t from-primary-dark/50 to-transparent"
                  />
                </div>
                {item.featured ? (
                  <div
                    aria-hidden="true"
                    className="h-0.5 w-full bg-linear-to-r from-transparent via-gold/70 to-transparent"
                  />
                ) : null}
                <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="size-4 text-gold" aria-hidden="true" />
                    {item.date}
                  </span>
                  <h3 className="text-lg font-bold leading-snug transition-colors duration-300 ease-smooth group-hover:text-gold">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.excerpt}
                  </p>
                  <Link
                    href="/news"
                    className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-gold transition-colors duration-300 ease-smooth hover:text-gold-soft"
                  >
                    {t("readMore")}
                    <ForwardIcon className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
