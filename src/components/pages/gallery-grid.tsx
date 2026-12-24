"use client";

import Image from "next/image";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { galleryCategoryKeys } from "@/lib/utils/constants";

export type GalleryItemView = {
  id: string;
  title: string;
  description: string;
  categoryKey: string;
  image: string;
  // Owner round 7 §7/§10 — sample media mode surfaced on the public grid.
  beforeImage?: string;
  afterImage?: string;
  isVideo?: boolean;
  videoUrl?: string;
};

export function GalleryGrid({ items }: { items: GalleryItemView[] }) {
  const t = useTranslations("pages.gallery");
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
          ...galleryCategoryKeys.map((key) => ({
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

      {/* Items grid — keyed by filter to replay the entrance animation */}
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
              className="group relative overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/50 hover:shadow-gold-lg"
            >
              <div className="relative aspect-[4/3] overflow-hidden">
                {item.isVideo && item.videoUrl ? (
                  /* Owner round 7 §10 — video samples render a quiet inline
                     player on the grid card (sound off until opened). */
                  <video
                    src={item.videoUrl}
                    poster={item.afterImage || item.image}
                    muted
                    playsInline
                    preload="metadata"
                    controls
                    className="size-full bg-black object-cover"
                  />
                ) : (
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-linear-to-t from-primary-dark/95 via-primary-dark/30 to-transparent"
                />
                <span className="absolute start-4 top-4 rounded-full border border-gold/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-gold backdrop-blur-sm">
                  {t(`categories.${item.categoryKey}`)}
                </span>
                {item.beforeImage && item.afterImage ? (
                  <span className="absolute end-4 top-4 rounded-full border border-white/30 bg-black/40 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                    {t("beforeAfterBadge")}
                  </span>
                ) : null}
                <div className="absolute inset-x-4 bottom-4 flex flex-col gap-1.5">
                  <h3 className="text-lg font-extrabold text-white drop-shadow-sm">
                    {item.title}
                  </h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-white/75">
                    {item.description}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
        {t("note")}
      </p>
    </div>
  );
}
