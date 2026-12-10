"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Pause,
  Play,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export type HeroSlide = {
  eyebrow: string; // kept in the data contract; no longer rendered (Phase 20 §2)
  titleStart: string;
  titleHighlight: string;
  subtitle: string;
};

const AUTOPLAY_MS = 7000;
const HERO_IMAGES = ["/images/hero-1.png", "/images/hero-2.png", "/images/hero-3.png"];

/**
 * Full-width luxury hero slider (≈88vh) with cross-fading slides,
 * slow Ken Burns zoom and a frosted glass control bar
 * (play/pause, prev/next, slide progress line, slide number and dots).
 */
export function HeroSlider({
  slides,
  slideAlts,
}: {
  slides: HeroSlide[];
  slideAlts: string[];
}) {
  const t = useTranslations("home.hero");
  const locale = useLocale();
  const dir = getDirection(locale);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  // Bumped by the RESUME event handlers (mouseleave / blur / play button) so
  // the progress fill remounts and restarts at 0 exactly when the autoplay
  // timer restarts — timer, pause and progress stay in sync without any
  // render-time effects.
  const [runId, setRunId] = useState(0);
  const count = slides.length;

  const goNext = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const goPrev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);
  const resume = useCallback(() => {
    setPaused(false);
    setRunId((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!autoplay || paused) return;
    const timer = window.setTimeout(goNext, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [index, autoplay, paused, goNext]);

  /* Locale-aware zero-padded slide numbers (۰۱ / 01 / ٠١) */
  const numberFmt = useMemo(
    () => new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }),
    [locale]
  );

  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;
  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const active = slides[index] ?? slides[0];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("ctaPrimary")}
      className="relative h-[88svh] min-h-[560px] w-full overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={resume}
      // Only KEYBOARD focus pauses autoplay. React's onFocus is the bubbling
      // focusin event: on mobile, a tap leaves the tapped control focused,
      // so an unconditional pause here never resumed (autoplay silently died
      // after a single tap). :focus-visible is true only for keyboard focus.
      onFocus={(event) => {
        if (
          event.target instanceof Element &&
          event.target.matches(":focus-visible")
        ) {
          setPaused(true);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          resume();
        }
      }}
    >
      {/* Slides: stacked images with cross-fade + Ken Burns zoom */}
      {slides.map((slide, i) => (
        <div
          key={i}
          aria-hidden={i !== index}
          className={cn(
            "absolute inset-0 transition-opacity duration-[1400ms] ease-smooth",
            i === index ? "opacity-100" : "opacity-0"
          )}
        >
          <Image
            src={HERO_IMAGES[i] ?? HERO_IMAGES[0]}
            alt={slideAlts[i] ?? ""}
            fill
            priority={i === 0}
            sizes="100vw"
            className={cn(
              "object-cover",
              i === index ? "animate-ken-burns" : "scale-[1.08]",
              i === index && (paused || !autoplay) && "ken-burns-paused"
            )}
          />
        </div>
      ))}

      {/* Elegant dark overlay (kept lighter so imagery shows through) + blend into page background */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-b from-black/45 via-primary-dark/30 to-primary-dark/65"
      />
      {/* Soft radial vignette behind the copy: keeps text crisp while the image stays visible */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_62%_58%_at_center,rgba(4,20,15,0.52),transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-background to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/3 size-[28rem] rounded-full bg-gold/10 blur-3xl"
      />

      {/* Slide content */}
      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col items-center justify-center px-4 text-center sm:px-6">
        <div key={index} className="flex flex-col items-center gap-7 sm:gap-8">
          {/* Phase 20 §2: hero eyebrow badge removed — the copy stands alone */}
          <h1 className="animate-fade-up-delay-1 max-w-4xl text-balance text-[2.5rem] font-black leading-[1.18] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)] sm:text-6xl sm:leading-[1.15] lg:text-[4.75rem] lg:leading-[1.1]">
            {active.titleStart}{" "}
            <span className="text-gradient-gold">{active.titleHighlight}</span>
          </h1>
          <p className="animate-fade-up-delay-2 max-w-2xl text-pretty text-base font-medium leading-relaxed text-white/85 drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] sm:text-lg sm:leading-relaxed">
            {active.subtitle}
          </p>
          <div className="animate-fade-up-delay-3 mt-2 flex flex-wrap items-center justify-center gap-3 sm:mt-4 sm:gap-4">
            <Button
              asChild
              size="lg"
              variant="gold"
              className="h-12 px-8 text-base font-bold transition-[transform,box-shadow] duration-300 ease-smooth hover:scale-[1.03] hover:shadow-gold-lg sm:h-14 sm:px-10 sm:text-lg"
            >
              <Link href="/#appointment">
                <CalendarPlus className="me-2 size-5" aria-hidden="true" />
                {t("ctaPrimary")}
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 border-white/40 bg-white/10 px-8 text-base text-white backdrop-blur-sm transition-[border-color,background-color,color,box-shadow] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast hover:shadow-gold sm:h-14 sm:px-10"
            >
              <Link href="/services">{t("ctaSecondary")}</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Modern frosted control bar: play/pause, prev/next, slide number,
          thin progress line and dots — mirrors naturally in RTL */}
      <div className="absolute inset-x-0 bottom-7 z-20 flex w-full justify-center px-4 sm:bottom-12">
        <div
          role="group"
          aria-label={t("controls")}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2 py-2 shadow-soft backdrop-blur-md sm:gap-2.5 sm:px-3.5"
        >
          {/* Play / Pause autoplay */}
          <button
            type="button"
            data-mgb=""
            onClick={() => {
              const enabling = !autoplay;
              setAutoplay(enabling);
              if (enabling) setRunId((n) => n + 1); // restart fill + timer together
            }}
            aria-label={autoplay ? t("pauseAutoplay") : t("playAutoplay")}
            aria-pressed={autoplay}
            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold transition-[border-color,background-color,color,box-shadow] duration-300 ease-smooth hover:bg-gold hover:text-gold-contrast hover:shadow-gold sm:size-11"
          >
            {autoplay ? (
              <Pause className="size-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="size-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/15" />

          {/* Previous (RTL-aware icon direction) */}
          <button
            type="button"
            data-mgb=""
            onClick={goPrev}
            aria-label={t("prevSlide")}
            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast sm:size-11"
          >
            <PrevIcon className="size-4.5" aria-hidden="true" />
          </button>

          {/* Slide number + thin progress line.
              P2: the track has an EXPLICIT width (w-10 mobile / w-28 desktop);
              the fill is a keyed CSS animation (scaleX 0→1 over AUTOPLAY_MS)
              whose transform-origin follows the reading direction (left in
              LTR, right in RTL) and whose animation-play-state freezes when
              autoplay is paused — timer, pause and progress stay in sync;
              when autoplay is disabled the bar shows a static full fill. */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <span className="flex items-baseline gap-1 tabular-nums">
              <span className="text-sm font-bold text-gold">
                {numberFmt.format(index + 1)}
              </span>
              <span className="text-[11px] font-medium text-white/50">
                / {numberFmt.format(count)}
              </span>
            </span>
            <div
              aria-hidden="true"
              className="relative h-0.5 w-10 overflow-hidden rounded-full bg-white/20 sm:w-28"
            >
              {autoplay ? (
                <span
                  key={`${index}-${runId}`}
                  className={cn(
                    "animate-hero-progress absolute inset-y-0 start-0 rounded-full bg-linear-to-r from-gold to-gold-soft",
                    dir === "rtl" ? "origin-right" : "origin-left"
                  )}
                  style={{
                    animationDuration: `${AUTOPLAY_MS}ms`,
                    animationPlayState: paused ? "paused" : "running",
                  }}
                />
              ) : (
                <span
                  className="absolute inset-y-0 start-0 w-full rounded-full bg-linear-to-r from-gold to-gold-soft"
                />
              )}
            </div>
          </div>

          {/* Dots — P2: the active dot expands by WIDTH into a deliberate pill
              (rounded-full kept), never by scale-x distortion, so the circle
              is never unintentionally squeezed into an ellipse. */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                data-mgb-dot=""
                onClick={() => setIndex(i)}
                aria-label={t("goToSlide", { n: i + 1 })}
                aria-current={i === index}
                className={cn(
                  "h-1.5 rounded-full transition-[width,background-color,box-shadow] duration-200 ease-smooth",
                  i === index
                    ? "w-5 bg-gold shadow-gold"
                    : "w-1.5 bg-white/35 hover:bg-white/70"
                )}
              />
            ))}
          </div>

          {/* Next (RTL-aware icon direction) */}
          <button
            type="button"
            data-mgb=""
            onClick={goNext}
            aria-label={t("nextSlide")}
            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast sm:size-11"
          >
            <NextIcon className="size-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
