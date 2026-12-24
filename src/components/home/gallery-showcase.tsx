"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, PlayCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { CompareSlider } from "@/components/home/before-after-section";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * Owner round 7 §10 — public gallery showcase: an AUTO-ADVANCING slider of
 * portfolio samples, behaving like the testimonials slider:
 *   - advances every 10 s;
 *   - pauses while the pointer hovers or a touch is active on the slider and
 *     resumes after leave/end;
 *   - a video sample (gallery video mode, §7) renders a real player inside
 *     its slide and pauses the rotation while the video plays;
 *   - accessible controls (labelled prev/next + dots with aria-current);
 *   - a FIXED aspect-ratio stage, so slides never jump the layout.
 *
 * When the content store has no published samples, the section falls back to
 * the original two static before/after cases — it never renders empty.
 */

export type GalleryShowcaseItem = {
  id: string;
  title: string;
  description: string;
  /** Still-mode pair (§7); `after` doubles as the poster for video items. */
  before?: string;
  after?: string;
  /** Video-mode sample (§7). */
  videoUrl?: string;
};

const ROTATE_MS = 10_000;

export function GalleryShowcase({
  items,
}: {
  items: GalleryShowcaseItem[];
}) {
  const t = useTranslations("home.portfolio");
  const locale = useLocale();
  const dir = getDirection(locale);
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;
  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  // Fail-soft fallback: the original static cases when the store is empty.
  const slides = useMemo<GalleryShowcaseItem[]>(() => {
    if (items.length > 0) return items;
    const staticItems = t.raw("items") as
      | { title: string; description: string }[]
      | undefined;
    return [
      {
        id: "static-1",
        title: staticItems?.[0]?.title ?? "",
        description: staticItems?.[0]?.description ?? "",
        before: "/images/case-before-1.png",
        after: "/images/case-after-1.png",
      },
      {
        id: "static-2",
        title: staticItems?.[1]?.title ?? "",
        description: staticItems?.[1]?.description ?? "",
        before: "/images/case-before-2.png",
        after: "/images/case-after-2.png",
      },
    ].filter((slide) => slide.title);
  }, [items, t]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const count = slides.length;
  const active = slides[index] ?? slides[0];

  const goTo = (next: number) => {
    if (count > 0) {
      setIndex(((next % count) + count) % count);
      // Manual navigation also resets the local video-player gate.
      setVideoPlaying(false);
    }
  };

  // Auto-advance: ONE interval, armed only when every pause gate is open.
  // Deps include `index` so manual navigation restarts the 10 s window.
  useEffect(() => {
    if (paused || videoPlaying || count <= 1) return;
    const timer = window.setInterval(
      () => setIndex((i) => (i + 1) % count),
      ROTATE_MS
    );
    return () => window.clearInterval(timer);
  }, [paused, videoPlaying, count, index]);

  // A slide change with a video resets the local player state — done inside
  // goTo (above); the auto-advance interval only runs while the video gate
  // is closed, so it never needs the reset.

  if (!active) return null;

  return (
    <div
      aria-roledescription="carousel"
      aria-label={t("title")}
      className="mx-auto w-full max-w-3xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      {/* Fixed-aspect stage — no layout jump between still and video slides */}
      <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-border/70 bg-card shadow-card sm:aspect-[16/10]">
        {active.videoUrl ? (
          <video
            key={active.id}
            src={active.videoUrl}
            poster={active.after || active.before}
            controls
            playsInline
            preload="metadata"
            className="size-full bg-black object-contain"
            onPlay={() => setVideoPlaying(true)}
            onPause={() => setVideoPlaying(false)}
            onEnded={() => setVideoPlaying(false)}
          />
        ) : active.before && active.after ? (
          <CompareSlider
            beforeSrc={active.before}
            afterSrc={active.after}
            alt={active.title}
            beforeLabel={t("before")}
            afterLabel={t("after")}
            hint={t("dragHint")}
          />
        ) : null}

        {/* Slide caption + video badge */}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-end justify-between gap-3">
          <div className="flex max-w-[75%] flex-col gap-0.5 rounded-xl bg-black/45 px-3 py-2 backdrop-blur-sm">
            <h3 className="text-base font-extrabold text-white drop-shadow-sm">
              {active.title}
            </h3>
            <p className="line-clamp-2 text-xs leading-relaxed text-white/80">
              {active.description}
            </p>
          </div>
          {active.videoUrl ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gold/40 bg-black/50 px-3 py-1 text-[11px] font-bold text-gold backdrop-blur-sm">
              <PlayCircle className="size-3.5" aria-hidden="true" />
              {t("videoBadge")}
            </span>
          ) : null}
        </div>
      </div>

      {/* Accessible controls: prev / dots / next (44px targets, RTL-aware) */}
      <div className="mt-5 flex items-center justify-center gap-3">
        <button
          type="button"
          data-mgb=""
          onClick={() => goTo(index - 1)}
          aria-label={t("prevCase")}
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card/70 text-foreground transition-colors duration-200 hover:border-gold/60 hover:text-gold"
        >
          <PrevIcon className="size-4.5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              data-mgb-dot=""
              onClick={() => goTo(i)}
              aria-label={t("goToCase", { n: i + 1 })}
              aria-current={i === index}
              className="relative flex size-6 items-center justify-center rounded-full"
            >
              <span
                className={cn(
                  "size-2 rounded-full transition-[background-color,box-shadow] duration-200 ease-smooth",
                  i === index ? "bg-gold shadow-gold" : "bg-border hover:bg-gold/50"
                )}
              />
            </button>
          ))}
        </div>

        <button
          type="button"
          data-mgb=""
          onClick={() => goTo(index + 1)}
          aria-label={t("nextCase")}
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card/70 text-foreground transition-colors duration-200 hover:border-gold/60 hover:text-gold"
        >
          <NextIcon className="size-4.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
