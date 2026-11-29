"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, CalendarPlus, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export type HeroSlide = {
  eyebrow: string;
  titleStart: string;
  titleHighlight: string;
  subtitle: string;
};

const AUTOPLAY_MS = 7000;
const HERO_IMAGES = ["/images/hero-1.png", "/images/hero-2.png", "/images/hero-3.png"];

/**
 * Full-width luxury hero slider (≈88vh) with cross-fading slides,
 * slow Ken Burns zoom, autoplay progress indicator and pause on hover.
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
  const count = slides.length;

  const goNext = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const goPrev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(goNext, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, goNext]);

  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;
  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const active = slides[index] ?? slides[0];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("ctaPrimary")}
      className="relative h-[88svh] min-h-[560px] w-full overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setPaused(false);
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
              i === index && !paused ? "animate-ken-burns" : "scale-[1.08]"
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
          <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-5 py-2 text-xs font-semibold tracking-wide text-gold backdrop-blur-sm sm:text-sm">
            <Sparkles className="size-4" aria-hidden="true" />
            {active.eyebrow}
          </span>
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
              className="h-12 px-8 text-base font-bold transition-all duration-300 ease-smooth hover:scale-[1.03] hover:shadow-gold-lg sm:h-14 sm:px-10 sm:text-lg"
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
              className="h-12 border-white/40 bg-white/10 px-8 text-base text-white backdrop-blur-sm transition-all duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast hover:shadow-gold sm:h-14 sm:px-10"
            >
              <Link href="/#services">{t("ctaSecondary")}</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Prev / Next arrows (RTL-aware direction) */}
      <button
        type="button"
        onClick={goPrev}
        aria-label={t("prevSlide")}
        className="absolute start-3 top-1/2 z-20 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/25 text-white backdrop-blur-sm transition-all duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast sm:start-6 sm:size-12"
      >
        <PrevIcon className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label={t("nextSlide")}
        className="absolute end-3 top-1/2 z-20 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/25 text-white backdrop-blur-sm transition-all duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast sm:end-6 sm:size-12"
      >
        <NextIcon className="size-5" aria-hidden="true" />
      </button>

      {/* Slide indicators with autoplay progress */}
      <div className="absolute bottom-16 z-20 flex w-full items-center justify-center gap-2.5 sm:bottom-20">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Slide ${i + 1}`}
            aria-current={i === index}
            className={cn(
              "group relative h-1.5 overflow-hidden rounded-full transition-all duration-500 ease-smooth",
              i === index ? "w-16 bg-white/25" : "w-6 bg-white/30 hover:bg-white/60"
            )}
          >
            {i === index ? (
              <span
                key={`progress-${index}-${paused ? "p" : "r"}`}
                className={cn(
                  "animate-hero-progress absolute inset-0 rounded-full bg-gold",
                  paused && "hero-progress-paused"
                )}
                style={{ "--hero-duration": `${AUTOPLAY_MS}ms` } as React.CSSProperties}
              />
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}
