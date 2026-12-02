import Image from "next/image";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { db } from "@/lib/db";
import { pickLocalized } from "@/lib/utils/localize";
import { formatDate } from "@/lib/utils/format-date";

const newsImages = ["/images/news-1.png", "/images/news-2.png", "/images/news-3.png"];

type NewsItem = {
  category: string;
  date: string;
  title: string;
  excerpt: string;
};

/**
 * Homepage news teaser — reads the SAME published articles the /news page
 * and the admin panel manage (single source of truth). Falls back to the
 * localized static copy only when the content store is empty.
 */
export async function NewsSection() {
  const t = await getTranslations("home.news");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const articles = await db.contentArticle.findMany({
    where: { published: true },
    orderBy: { publishedAt: "desc" },
    take: 3,
  });

  const items: NewsItem[] = articles.length
    ? articles.map((article) => ({
        category: article.categoryKey,
        date: formatDate(article.publishedAt, locale),
        title: pickLocalized(article, "title", locale),
        excerpt: pickLocalized(article, "excerpt", locale),
      }))
    : ((t.raw("items") ?? []) as NewsItem[]);

  return (
    <section
      id="news"
      className="relative scroll-mt-24 bg-card/30 py-24 sm:py-32"
    >
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <SectionHeading
            eyebrow={t("eyebrow")}
            title={t("title")}
            subtitle={t("subtitle")}
          />
        </Reveal>

        <div className="grid gap-6 md:grid-cols-3">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={(i % 3) * 120}>
              <article className="group flex h-full flex-col overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold">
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
                  <span className="absolute start-4 top-4 rounded-full bg-gold px-3 py-1 text-[11px] font-bold text-gold-contrast shadow-gold">
                    {item.category}
                  </span>
                </div>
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
