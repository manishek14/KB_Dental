"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  // Owner round §8 — CMS-backed slides carry their own image/alt and the
  // «رزرو نوبت»/«مشاهده خدمات» CTA toggle; the i18n fallback keeps undefined.
  image?: string;
  imageAlt?: string;
  ctaVisible?: boolean;
};

const AUTOPLAY_MS = 7000;
const SWIPE_THRESHOLD_PX = 48;
const HERO_IMAGES = ["/images/hero-1.png", "/images/hero-2.png", "/images/hero-3.png"];

/**
 * Full-width luxury hero slider (≈88vh) with cross-fading slides,
 * slow Ken Burns zoom and a frosted glass control bar
 * (play/pause, prev/next, slide progress line, slide number and dots).
 *
 * Autoplay contract (audit §3B):
 *   ONE timing source drives BOTH the slide advance and the visible
 *   progress bar. A shared `elapsedRef` counts the milliseconds the
 *   current slide has been displayed:
 *     - the autoplay `setTimeout` uses the remaining time,
 *     - a rAF loop paints the bar from the same elapsed value,
 *     - pause/hover/hidden-tab accumulate elapsed and stop both timers,
 *     - resume continues from where it stopped,
 *     - any manual navigation (arrows/dots/swipe) resets elapsed to 0,
 *     - index/unmount cleanups tear the timers down (no leaks, no
 *       double timers).
 */
export function HeroSlider({
  slides,
  slideAlts,
  textVisibility,
}: {
  slides: HeroSlide[];
  slideAlts: string[];
  /** Owner round §8 — per-slide overlay copy visibility; default true. */
  textVisibility?: boolean[];
}) {
  const t = useTranslations("home.hero");
  const locale = useLocale();
  const dir = getDirection(locale);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  // Owner §9 — visible countdown to the next slide, driven by the SAME
  // elapsed window as the progress bar (seconds, locale digits).
  const [remainingS, setRemainingS] = useState(AUTOPLAY_MS / 1000);
  const count = slides.length;

  // ---- shared single-source-of-truth timer state -------------------------
  const elapsedRef = useRef(0); // ms the current slide has been shown
  const startedAtRef = useRef<number | null>(null); // window start of the run
  const runningRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const autoplayRef = useRef(autoplay);
  const pausedRef = useRef(paused);
  const visibilityRef = useRef<string>("visible");

  const paintProgress = useCallback(() => {
    const bar = progressRef.current;
    const elapsed = Math.min(elapsedRef.current, AUTOPLAY_MS);
    if (bar) {
      // The bar keeps origin-left / rtl:origin-right from the CSS classes, so
      // the fill direction is correct in both LTR and RTL with one transform.
      bar.style.transform = `scaleX(${elapsed / AUTOPLAY_MS})`;
    }
    setRemainingS(Math.ceil((AUTOPLAY_MS - elapsed) / 1000));
  }, []);

  const stopRun = useCallback(() => {
    if (runningRef.current && startedAtRef.current !== null) {
      // Accumulate the partial progress BEFORE freezing — resume continues
      // from exactly where this run stopped. (The rAF loop only PAINTS the
      // elapsed window; this accumulation is the single writer, so nothing
      // is ever double-counted.)
      elapsedRef.current += performance.now() - startedAtRef.current;
      if (elapsedRef.current >= AUTOPLAY_MS) {
        elapsedRef.current = AUTOPLAY_MS;
      }
    }
    startedAtRef.current = null;
    runningRef.current = false;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    paintProgress();
  }, [paintProgress]);

  const startRun = useCallback(() => {
    if (runningRef.current) return;
    if (count <= 1) return;
    if (visibilityRef.current !== "visible") return;
    runningRef.current = true;
    startedAtRef.current = performance.now();

    const remaining = Math.max(0, AUTOPLAY_MS - elapsedRef.current);
    // Slide advance — the ONLY timeout in the component.
    timerRef.current = window.setTimeout(() => {
      runningRef.current = false;
      startedAtRef.current = null;
      timerRef.current = null;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      elapsedRef.current = 0; // the index effect paints the reset bar
      setIndex((i) => (i + 1) % count);
    }, remaining);

    // Progress painting — reads the SAME elapsed window as the timeout,
    // without writing it (the single writer is stopRun's accumulation),
    // so pausing mid-frame can never double-count time.
    const loop = (ts: number) => {
      const bar = progressRef.current;
      if (bar && startedAtRef.current !== null) {
        const elapsedMs =
          elapsedRef.current + (ts - startedAtRef.current);
        const pct = Math.min(1, elapsedMs / AUTOPLAY_MS);
        bar.style.transform = `scaleX(${pct})`;
        setRemainingS(Math.max(0, Math.ceil((AUTOPLAY_MS - elapsedMs) / 1000)));
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
  }, [count, paintProgress]);

  useEffect(() => {
    autoplayRef.current = autoplay;
  }, [autoplay]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  /** True when every pause gate is open and the run should be live. */
  const shouldRun = useCallback(
    () =>
      autoplayRef.current &&
      !pausedRef.current &&
      visibilityRef.current === "visible" &&
      count > 1,
    [count]
  );

  // Slide change → progress restarts from zero for the new slide. Declared
  // BEFORE the arm/disarm effect: React runs every cleanup before any setup,
  // so the ordering here is [stopRun(accumulate stale)] → [reset to 0] →
  // [startRun for the new slide with a clean 7s window].
  useEffect(() => {
    elapsedRef.current = 0;
    paintProgress();
  }, [index, paintProgress]);

  // Arm/disarm the shared run when any gate changes.
  useEffect(() => {
    if (shouldRun()) {
      startRun();
    } else {
      stopRun();
    }
    return stopRun;
  }, [index, autoplay, paused, shouldRun, startRun, stopRun]);

  // Page visibility: freeze on hide, continue the same slide on return.
  useEffect(() => {
    const onVisibility = () => {
      visibilityRef.current = document.visibilityState;
      if (shouldRun()) {
        startRun();
      } else {
        stopRun();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopRun();
    };
  }, [shouldRun, startRun, stopRun]);

  // ---- navigation --------------------------------------------------------

  const goTo = useCallback(
    (next: number) => {
      setIndex((current) => {
        const target = ((next % count) + count) % count;
        return target === current ? current : target;
      });
    },
    [count]
  );

  const goNext = useCallback(() => goTo(index + 1), [goTo, index]);
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index]);

  const onTouchStart = useCallback(
    (event: React.TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      (event.currentTarget as HTMLElement).dataset.swipeStartX = String(
        touch.clientX
      );
    },
    []
  );

  const onTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      const el = event.currentTarget as HTMLElement;
      const startX = Number(el.dataset.swipeStartX ?? "");
      if (!Number.isFinite(startX)) return;
      delete el.dataset.swipeStartX;
      const touch = event.changedTouches[0];
      if (!touch) return;
      if (Math.abs(touch.clientX - startX) < SWIPE_THRESHOLD_PX) return;
      // Swipe direction is screen-space, not document-space: moving the
      // finger left always reveals the NEXT image in reading order.
      if (touch.clientX < startX) {
        goNext();
      } else {
        goPrev();
      }
    },
    [goNext, goPrev]
  );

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
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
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
            src={slide.image ?? HERO_IMAGES[i] ?? HERO_IMAGES[0]}
            alt={slide.imageAlt ?? slideAlts[i] ?? ""}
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
      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col items-center justify-center px-4 pb-28 text-center sm:px-6 sm:pb-32">
        {/* §mobile-hero: the content container reserves the control-bar zone
            below the CTA row. Owner round 7 §3 — at mid heights (~1253×628)
            the centered copy previously came within/over the frosted control
            pill (its top edge sits ~108px from the bottom at sm): the bottom
            padding now guarantees a ≥20px visible gap between the CTA row
            and the control bar at EVERY breakpoint where both are visible
            (mobile bar top ≈84px → pb-28 = 112px gives ~28px; sm → pb-32 =
            128px gives ~20px). Tap targets, progress bar and countdown are
            untouched — only the reserved zone below the CTAs grew. */}
        <div key={index} className={cn(
          "flex flex-col items-center gap-7 sm:gap-8",
          textVisibility?.[index] === false &&
            // §8 — text OFF hides the copy WITHOUT leaving an empty box:
            // only the CTAs render, centered as before.
            "[&>h1]:hidden [&>p]:hidden",
        )}>
          {/* Phase 20 §2: hero eyebrow badge removed — the copy stands alone */}
          <h1 className="animate-fade-up-delay-1 max-w-4xl text-balance text-[2.5rem] font-black leading-[1.18] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)] sm:text-6xl sm:leading-[1.15] lg:text-[4.75rem] lg:leading-[1.1]">
            {active.titleStart}{" "}
            <span className="text-gradient-gold">{active.titleHighlight}</span>
          </h1>
          <p className="animate-fade-up-delay-2 max-w-2xl text-pretty text-base font-medium leading-relaxed text-white/85 drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] sm:text-lg sm:leading-relaxed">
            {active.subtitle}
          </p>
          <div className={cn(
            "animate-fade-up-delay-3 mt-2 flex flex-wrap items-center justify-center gap-3 sm:mt-4 sm:gap-4",
            active.ctaVisible === false && "hidden",
          )}>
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
              /* §4 hover readability: the outline variant ships its own
                 hover:bg-accent / hover:text-accent-foreground /
                 dark:hover:bg-input/50 — same specificity as our gold hover,
                 so stylesheet order decides (and light `accent` under white
                 text made the label unreadable). The trailing `!` important
                 utilities win deterministically in light AND dark themes:
                 gold fill + gold-contrast text on hover/focus. */
              className="h-12 border-white/40! bg-white/10! px-8 text-base text-white! backdrop-blur-sm transition-[border-color,background-color,color,box-shadow] duration-300 ease-smooth hover:border-gold! hover:bg-gold! hover:text-gold-contrast! hover:shadow-gold focus-visible:border-gold! focus-visible:bg-gold! focus-visible:text-gold-contrast! sm:h-14 sm:px-10"
            >
              <Link href="/services">{t("ctaSecondary")}</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Modern frosted control bar: play/pause, prev/next, slide number,
          thin progress line and dots — mirrors naturally in RTL.
          §mobile-hierarchy: on small screens the bar slims down to
          prev + dots + next only (autoplay stays enabled; swipe works),
          so the controls read as a quiet footer row instead of competing
          with the primary CTAs above. */}
      <div className="absolute inset-x-0 bottom-6 z-20 flex w-full justify-center px-4 sm:bottom-12">
        <div
          role="group"
          aria-label={t("controls")}
          className="flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-2 shadow-soft backdrop-blur-md sm:gap-2.5 sm:px-3.5"
        >
          {/* Play / Pause autoplay — desktop control; on mobile the bar
              stays quiet (autoplay runs, swipe navigates). */}
          <button
            type="button"
            data-mgb=""
            onClick={() => setAutoplay((v) => !v)}
            aria-label={autoplay ? t("pauseAutoplay") : t("playAutoplay")}
            aria-pressed={autoplay}
            className="hidden size-10 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold transition-[border-color,background-color,color,box-shadow] duration-300 ease-smooth hover:bg-gold hover:text-gold-contrast hover:shadow-gold sm:flex sm:size-11"
          >
            {autoplay ? (
              <Pause className="size-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="size-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-white/15 sm:block" />

          {/* Previous (RTL-aware icon direction) — 44px mobile target */}
          <button
            type="button"
            data-mgb=""
            onClick={goPrev}
            aria-label={t("prevSlide")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-white transition-[background-color,color] duration-300 ease-smooth hover:bg-gold sm:size-11 sm:border sm:border-white/25 sm:hover:border-gold sm:hover:text-gold-contrast"
          >
            <PrevIcon className="size-4.5" aria-hidden="true" />
          </button>

          {/* Slide number + progress line + countdown (owner §9).
              A REAL slide timer (§3B): fills 0→100% over AUTOPLAY_MS for the
              displayed slide and resets with every slide change; freezes
              while paused. The bar is now clearly visible on mobile AND
              desktop (h-1, w-14/w-28) and the locale-formatted seconds
              countdown shows the time to the next slide — the control no
              longer reads as an empty broken line. */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <span className="hidden items-baseline gap-1 tabular-nums sm:flex">
              <span className="text-sm font-bold text-gold">
                {numberFmt.format(index + 1)}
              </span>
              <span className="text-[11px] font-medium text-white/50">
                / {numberFmt.format(count)}
              </span>
            </span>
            <div
              aria-hidden="true"
              className="relative h-1 w-14 overflow-hidden rounded-full bg-white/20 sm:w-28"
            >
              <span
                ref={progressRef}
                /* w-full is the actual bug behind "the bar never fills":
                   an absolutely-positioned empty span has zero intrinsic
                   width, so scaleX() painted nothing at any progress. */
                className="absolute inset-y-0 start-0 w-full rounded-full bg-linear-to-r from-gold to-gold-soft origin-left rtl:origin-right will-change-transform"
                style={{ transform: "scaleX(0)" }}
              />
            </div>
            <span
              aria-hidden="true"
              className="min-w-4 text-center text-[11px] font-bold text-gold tabular-nums"
            >
              {numberFmt.format(remainingS)}
            </span>
          </div>

          {/* Dots — always perfect circles (audit §3A): fixed diameter in
              every state; the active dot is marked by gold color and a soft
              glow only. No scale, no stretching, no radius morphing. Each
              dot sits in a 24px flex hit-area wrapper so the touch target
              is comfortable without changing the visual. */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                data-mgb-dot=""
                onClick={() => goTo(i)}
                aria-label={t("goToSlide", { n: i + 1 })}
                aria-current={i === index}
                className="relative flex size-6 items-center justify-center rounded-full"
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full transition-[background-color,box-shadow] duration-200 ease-smooth",
                    i === index ? "bg-gold" : "bg-white/35 hover:bg-white/70"
                  )}
                />
              </button>
            ))}
          </div>

          {/* Next (RTL-aware icon direction) — 44px mobile target */}
          <button
            type="button"
            data-mgb=""
            onClick={goNext}
            aria-label={t("nextSlide")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-white transition-[background-color,color] duration-300 ease-smooth hover:bg-gold sm:size-11 sm:border sm:border-white/25 sm:hover:border-gold sm:hover:text-gold-contrast"
          >
            <NextIcon className="size-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
