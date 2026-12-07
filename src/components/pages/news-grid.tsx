"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { newsCategoryKeys } from "@/lib/utils/constants";

export type NewsItemView = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  categoryKey: string;
  image: string;
  dateLabel: string;
};

export function NewsGrid({ items }: { items: NewsItemView[] }) {
  const t = useTranslations("pages.news");
  const locale = useLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [active, setActive] = useState<string>("all");
  const filtered =
    active === "all" ? items : items.filter((i) => i.categoryKey === active);

  return (
    <div className="flex flex-col gap-8">
      {/* Category filter chips */}
      <div
        role="group"
        aria-label={t("title")}
        className="flex flex-wrap items-center gap-2.5"
      >
        {[
          { key: "all", label: t("filterAll") },
          ...newsCategoryKeys.map((key) => ({
            key,
            label: t(`categories.${key}`),
          })),
        ].map((chip) => {
          const isActive = active === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              data-mgb=""
              onClick={() => setActive(chip.key)}
              aria-pressed={isActive}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-semibold transition-[color,background-color,border-color] duration-200 ease-smooth",
                isActive
                  ? "border-gold bg-gold text-gold-contrast shadow-gold"
                  : "border-border bg-card/60 text-muted-foreground hover:border-gold/50 hover:text-gold"
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <div
          key={active}
          className="animate-fade-up grid gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8"
        >
          {filtered.map((item) => (
            <article
              key={item.id}
              className="group flex h-full flex-col overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/50 hover:shadow-gold-lg"
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                <Image
                  src={item.image}
                  alt={item.title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                />
                <span className="absolute start-4 top-4 rounded-full border border-gold/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-gold backdrop-blur-sm">
                  {t(`categories.${item.categoryKey}`)}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2.5 p-6">
                <span className="text-xs text-muted-foreground">
                  {item.dateLabel}
                </span>
                <h3 className="text-lg font-extrabold leading-snug transition-colors duration-300 ease-smooth group-hover:text-gold">
                  {item.title}
                </h3>
                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {item.excerpt}
                </p>
                <Link
                  href={`/news/${item.slug}`}
                  className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-gold transition-[gap,color] duration-300 ease-smooth hover:gap-2.5 hover:text-gold-soft"
                >
                  {t("readMore")}
                  <ForwardIcon className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
