"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, PlayCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { CompareSlider } from "@/components/home/before-after-section";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * Owner round §2A — public gallery showcase, rebuilt in the image of the
 * testimonials («کامنت ها») slider:
 *   - a 3-card strip: the CENTER card is fully active/readable; the left and
 *     right neighbours peek at the container edges, dimmed, and carry the
 *     same black edge-shadow vignette the testimonials viewport has
 *     («حاشیه های باکس های راست و چپ سایه سیاه باشه دقیقا مانند کامنت ها»);
 *   - sample swaps are a real Embla spring transition (~350-400 ms), never a
 *     hard cut;
 *   - auto-advance waits 7 s, and the wait STARTS when the user lifts the
 *     hover or ends the touch — while the pointer is over the strip or a
 *     touch is held, the timer is fully paused (timeout scheduler, not an
 *     interval, so no early fire);
 *   - a playing video freezes the rotation until it pauses/ends;
 *   - fixed aspect stage (aspect-[4/3] → sm:aspect-[16/10]) — no layout
 *     jump between still and video slides, no overflow at ~386 px;
 *   - Embla dragging is disabled on purpose: the before/after CompareSlider
 *     owns the horizontal pointer gesture inside the active card;
 *   - dots + labelled prev/next arrows remain (44 px targets, RTL-aware).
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

/** Owner §2C: wait 7 seconds after hover-lift / touch-end, then advance. */
const AUTOPLAY_MS = 7_000;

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

  // Fail-soft fallback: the original static cases when the store has fewer
  // than THREE published samples (hotfix §2 — the strip must ALWAYS rotate
  // ≥3 slides: store rows first, static cases top up the remainder).
  const slides = useMemo<GalleryShowcaseItem[]>(() => {
    if (items.length >= 3) return items;
    const staticItems = t.raw("items") as
      | { title: string; description: string }[]
      | undefined;
    const staticPool: GalleryShowcaseItem[] = [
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
      {
        id: "static-3",
        title: staticItems?.[2]?.title ?? "",
        description: staticItems?.[2]?.description ?? "",
        // Single-image sample — rendered by the image-only branch below,
        // same as store rows without a pair. §10 audit follow-up: was
        // news-1.png (the REJECTED lobby shot); the static fallback must
        // obey the same clinical-only rule as the seed list.
        after: "/images/case-after-3.png",
      },
    ].filter((slide) => slide.title);
    const merged = [...items];
    for (const fallback of staticPool) {
      if (merged.length >= 3) break;
      merged.push(fallback);
    }
    return merged;
  }, [items, t]);

  const [api, setApi] = useState<CarouselApi | null>(null);
  const [index, setIndex] = useState(0);
  const [hoverPause, setHoverPause] = useState(false);
  const [touchHold, setTouchHold] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const count = slides.length;

  // Track the selected snap so the center/side styling follows every
  // transition (manual navigation and auto-advance alike).
  const onSelect = useCallback(() => {
    if (api) {
      setIndex(api.selectedScrollSnap());
    }
  }, [api]);

  useEffect(() => {
    if (!api) return;
    api.on("select", onSelect);
    // Initial index read goes through rAF (never setState synchronously in
    // the effect body): Embla reports the selected snap asynchronously.
    const raf = window.requestAnimationFrame(onSelect);
    return () => {
      window.cancelAnimationFrame(raf);
      api.off("select", onSelect);
    };
  }, [api, onSelect]);

  const goTo = (next: number) => {
    if (!api || count === 0) return;
    // Manual navigation also resets the local video-player gate.
    setVideoPlaying(false);
    api.scrollTo(((next % count) + count) % count);
  };

  // Auto-advance: ONE timeout, armed only when every pause gate is open.
  // Deps include `index`, so a manual navigation restarts the full 7 s wait;
  // as a timeout (not an interval) it can never fire mid-pause. It wraps via
  // the same modulo as the manual arrows — Embla silently disables loop mode
  // when two slides barely cover the viewport, and a bare scrollNext() would
  // then die at the last snap.
  useEffect(() => {
    if (hoverPause || touchHold || videoPlaying || count <= 1 || !api) return;
    const timer = window.setTimeout(
      () => api.scrollTo((index + 1) % count),
      AUTOPLAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [api, hoverPause, touchHold, videoPlaying, count, index]);

  if (count === 0) return null;

  return (
    <div
      aria-roledescription="carousel"
      aria-label={t("title")}
      className="mx-auto w-full max-w-5xl"
      onMouseEnter={() => setHoverPause(true)}
      onMouseLeave={() => setHoverPause(false)}
      onTouchStart={() => setTouchHold(true)}
      onTouchEnd={() => setTouchHold(false)}
      onTouchCancel={() => setTouchHold(false)}
    >
      {/* 3-card strip with edge vignette — same mask language as the
          testimonials viewport (.gallery-viewport in globals.css). */}
      <Carousel
        setApi={setApi}
        opts={{
          loop: true,
          align: "center",
          direction: dir,
          duration: 30,
          // The active card's CompareSlider owns horizontal pointer input.
          watchDrag: false,
        }}
        className="gallery-viewport w-full"
      >
        <CarouselContent className="py-2">
          {slides.map((slide, i) => {
            const isActive = i === index;
            return (
              <CarouselItem
                key={slide.id}
                aria-hidden={!isActive}
                className="basis-[92%] pl-4 sm:basis-[82%] lg:basis-[70%]"
              >
                <div
                  className={cn(
                    "relative aspect-[4/3] overflow-hidden rounded-card border border-border/70 bg-card sm:aspect-[16/10]",
                    // Real transition on every swap (opacity + scale + shadow,
                    // ~400 ms ease) — side cards read as darkened vignettes
                    // with a black edge shadow, center stays fully readable.
                    "transition-[opacity,transform,box-shadow,filter] duration-[400ms] ease-smooth",
                    isActive
                      ? "scale-100 opacity-100 shadow-card"
                      // Hotfix §2 — side cards read as clearly SECONDARY:
                      // scaled to ~0.85 (0.88 on phones), dimmed, black edge
                      // vignette. The Embla viewport clips their paint, so
                      // the peeks can never spill into horizontal page
                      // scroll; the edge-fade mask keeps the vignette.
                      : "pointer-events-none scale-[0.88] opacity-40 brightness-[0.55] shadow-[0_0_44px_12px_rgba(0,0,0,0.6)] sm:scale-[0.85]"
                  )}
                >
                  {isActive ? (
                    slide.videoUrl ? (
                      <video
                        key={slide.id}
                        src={slide.videoUrl}
                        poster={slide.after || slide.before}
                        controls
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 size-full bg-black object-contain"
                        onPlay={() => setVideoPlaying(true)}
                        onPause={() => setVideoPlaying(false)}
                        onEnded={() => setVideoPlaying(false)}
                      />
                    ) : slide.before && slide.after ? (
                      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-4">
                        <div className="relative aspect-square h-full">
                          <CompareSlider
                            beforeSrc={slide.before}
                            afterSrc={slide.after}
                            alt={slide.title}
                            beforeLabel={t("before")}
                            afterLabel={t("after")}
                            hint={t("dragHint")}
                          />
                        </div>
                      </div>
                    ) : slide.after || slide.before ? (
                      // Image-only sample (store rows with a single photo;
                      // no before/after pair) — still a fully readable card.
                      <Image
                        src={slide.after || slide.before || ""}
                        alt={slide.title}
                        fill
                        sizes="(max-width: 1024px) 100vw, 55vw"
                        className="object-cover"
                        draggable={false}
                      />
                    ) : null
                  ) : (
                    // Side neighbours: static preview only — no live player,
                    // no interactive slider, nothing readable.
                    (slide.after || slide.before) && (
                      <Image
                        src={slide.after || slide.before || ""}
                        alt=""
                        fill
                        sizes="(max-width: 1024px) 100vw, 40vw"
                        className="object-cover"
                        draggable={false}
                      />
                    )
                  )}

                  {/* Slide caption + video badge */}
                  <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-end justify-between gap-3">
                    <div className="flex max-w-[75%] flex-col gap-0.5 rounded-xl bg-black/45 px-3 py-2 backdrop-blur-sm">
                      <h3 className="text-base font-extrabold text-white drop-shadow-sm">
                        {slide.title}
                      </h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-white/80">
                        {slide.description}
                      </p>
                    </div>
                    {slide.videoUrl && isActive ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gold/40 bg-black/50 px-3 py-1 text-[11px] font-bold text-gold backdrop-blur-sm">
                        <PlayCircle className="size-3.5" aria-hidden="true" />
                        {t("videoBadge")}
                      </span>
                    ) : null}
                  </div>
                </div>
              </CarouselItem>
            );
          })}
        </CarouselContent>
      </Carousel>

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
