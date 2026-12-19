"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  Quote,
  Star,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { EmblaCarouselType } from "embla-carousel";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";

type Testimonial = { name: string; role: string; text: string };

/** Delay between automatic advances (ms). */
const AUTOPLAY_DELAY = 4500;
/** Pause after any manual interaction before autoplay resumes (ms).
 *  Phase 20 §3: a clear 8-second interruption, then autoplay resumes
 *  automatically — touch must never stop the slider permanently. */
const MANUAL_PAUSE_MS = 8000;

function TestimonialCard({ item }: { item: Testimonial }) {
  const textRef = useRef<HTMLQuoteElement>(null);
  const [clamped, setClamped] = useState(false);

  // Detect CSS line-clamping so the truncated tail can fade out softly
  // instead of being cut off abruptly (Phase 19 §11.3). The full text
  // always stays in the DOM — screen readers are unaffected by the mask.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const check = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [item.text]);

  return (
    <figure className="flex h-full flex-col gap-4 rounded-card border border-border/70 bg-card p-6 shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold sm:p-7">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
          <Quote className="size-5 text-gold" aria-hidden="true" />
        </span>
        <span className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="size-4 fill-gold text-gold" />
          ))}
        </span>
      </div>
      <blockquote
        ref={textRef}
        className={cn(
          "flex-1 text-sm leading-relaxed text-foreground/90 sm:text-[0.95rem]",
          "line-clamp-6",
          clamped && "testimonial-text-fade"
        )}
      >
        {item.text}
      </blockquote>
      <figcaption className="flex items-center gap-3 border-t border-border/60 pt-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-linear-to-br from-primary-light to-primary-dark text-base font-extrabold text-gold ring-1 ring-gold/30">
          {item.name.trim().charAt(0)}
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-bold">{item.name}</span>
          <span className="text-xs text-gold">{item.role}</span>
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * Testimonials carousel (Phase 19 §11.2/§11.3).
 *
 * Autoplay engine — advances automatically and loops; pauses on hover,
 * keyboard focus inside the carousel, manual interaction, hidden tab,
 * or when the section leaves the viewport; fully disabled under
 * `prefers-reduced-motion`. A visible play/pause control gives users
 * explicit control (WCAG 2.2.2).
 */
export function TestimonialsSlider({ items }: { items: Testimonial[] }) {
  const t = useTranslations("home.testimonials");
  const locale = useLocale();
  const dir = getDirection(locale);

  const [api, setApi] = useState<EmblaCarouselType>();
  const [selected, setSelected] = useState(0);
  const [autoplayOn, setAutoplayOn] = useState(true);

  const rootRef = useRef<HTMLDivElement>(null);
  const hoverPaused = useRef(false);
  const focusPaused = useRef(false);
  const inView = useRef(false);
  const reducedMotion = useRef(false);
  const lastInteraction = useRef(0);
  const autoplayOnRef = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Live state of the armed advance timer — drives the visible progress bar. */
  const timerState = useRef<{ startedAt: number; wait: number } | null>(null);
  const timerArmed = useRef(false);
  const progressRef = useRef<HTMLSpanElement>(null);
  const countdownRef = useRef<HTMLSpanElement>(null);
  const lastCountdown = useRef("");
  /** Latest translator, reachable from the rAF loop without effect churn. */
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const onSelect = useCallback((emblaApi: EmblaCarouselType) => {
    setSelected(emblaApi.selectedScrollSnap());
  }, []);

  useEffect(() => {
    if (!api) return;
    api.on("select", onSelect);
    api.on("reInit", onSelect);
    return () => {
      api.off("select", onSelect);
      api.off("reInit", onSelect);
    };
  }, [api, onSelect]);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    // Disarm — the progress bar freezes at its current fill while paused.
    timerArmed.current = false;
  }, []);

  // Latest scheduler, reachable from timers and event handlers without a
  // self-referencing dependency cycle.
  const scheduleRef = useRef<() => void>(() => {});

  const schedule = useCallback(() => {
    clearTimer();
    if (!api) return;
    // Hard gates: user toggle, reduced motion, hidden tab, off-screen.
    if (!autoplayOnRef.current || reducedMotion.current) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!inView.current || hoverPaused.current || focusPaused.current) return;
    // Soft gate: recent manual interaction delays the next advance.
    const sinceInteraction = Date.now() - lastInteraction.current;
    const wait =
      sinceInteraction < MANUAL_PAUSE_MS
        ? MANUAL_PAUSE_MS - sinceInteraction
        : AUTOPLAY_DELAY;
    // Arm the visible progress bar in lock-step with the real timer.
    timerState.current = { startedAt: Date.now(), wait };
    timerArmed.current = true;
    timer.current = setTimeout(() => {
      api.scrollNext();
      scheduleRef.current();
    }, wait);
  }, [api, clearTimer]);

  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);

  // Keep the user toggle in a ref (the scheduler is not re-created on toggle).
  useEffect(() => {
    autoplayOnRef.current = autoplayOn;
    scheduleRef.current();
  }, [autoplayOn]);

  // Wire every pause/resume source to the scheduler.
  useEffect(() => {
    const root = rootRef.current;
    if (!api || !root) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = motionQuery.matches;
    const onMotionChange = () => {
      reducedMotion.current = motionQuery.matches;
      scheduleRef.current();
    };
    motionQuery.addEventListener("change", onMotionChange);

    const io = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.isIntersecting;
        scheduleRef.current();
      },
      { threshold: 0.35 }
    );
    io.observe(root);

    const onVisibility = () => scheduleRef.current();
    // Phase 20 §3 — hover pause ONLY where hover actually exists. On pure
    // touch devices pointerenter/leave fire on taps and would leave the
    // slider stalled until the next tap elsewhere.
    const canHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    const onPointerEnter = () => {
      hoverPaused.current = true;
      scheduleRef.current();
    };
    const onPointerLeave = () => {
      hoverPaused.current = false;
      scheduleRef.current();
    };
    // Phase 20 §3 — pause ONLY for real keyboard focus. A mouse click
    // focuses its target too, but `:focus-visible` stays false for pointer
    // input — so clicking a dot/arrow no longer silently stops autoplay
    // until focus happens to leave the carousel.
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        typeof target.matches === "function" &&
        target.matches(":focus-visible")
      ) {
        focusPaused.current = true;
        scheduleRef.current();
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      if (!root.contains(event.relatedTarget as Node | null)) {
        focusPaused.current = false;
        scheduleRef.current();
      }
    };
    const onManualInteraction = () => {
      lastInteraction.current = Date.now();
      scheduleRef.current();
    };

    if (canHover) {
      root.addEventListener("pointerenter", onPointerEnter);
      root.addEventListener("pointerleave", onPointerLeave);
    }
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);
    root.addEventListener("pointerdown", onManualInteraction, true);
    root.addEventListener("keydown", onManualInteraction, true);
    root.addEventListener("wheel", onManualInteraction, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    scheduleRef.current();
    return () => {
      clearTimer();
      motionQuery.removeEventListener("change", onMotionChange);
      io.disconnect();
      if (canHover) {
        root.removeEventListener("pointerenter", onPointerEnter);
        root.removeEventListener("pointerleave", onPointerLeave);
      }
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
      root.removeEventListener("pointerdown", onManualInteraction, true);
      root.removeEventListener("keydown", onManualInteraction, true);
      root.removeEventListener("wheel", onManualInteraction);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [api, clearTimer]);

  // Visible countdown — one rAF paints BOTH the remaining-seconds label
  // and the gold fill, reading the ACTUAL armed timer so the display can
  // never drift from autoplay. rAF is throttled/stopped by the browser
  // for hidden tabs.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const bar = progressRef.current;
      const text = countdownRef.current;
      const st = timerState.current;
      const armed = st && timerArmed.current;
      if (bar && armed) {
        const pct = Math.min(1, (Date.now() - st.startedAt) / st.wait);
        bar.style.transform = `scaleX(${pct})`;
      }
      // timer disarmed → fill freezes while paused (no repaint needed).
      if (text) {
        const label = armed
          ? tRef.current("nextIn", {
              seconds: Math.max(
                0,
                Math.ceil((st.wait - (Date.now() - st.startedAt)) / 1000)
              ),
            })
          : tRef.current("timerPaused");
        if (label !== lastCountdown.current) {
          lastCountdown.current = label;
          text.textContent = label;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;
  const PauseIcon = autoplayOn ? Pause : Play;
  const autoplayLabel = autoplayOn ? t("pauseAutoplay") : t("playAutoplay");

  return (
    <div ref={rootRef} className="mx-auto flex max-w-6xl flex-col gap-8">
      <Carousel
        setApi={setApi}
        opts={{ loop: true, align: "start", direction: dir, duration: 30 }}
        className="testimonials-viewport px-4 sm:px-6"
      >
        {/* `testimonials-viewport` mounts a symmetric position-fixed edge
            fade (see globals.css): partially visible cards fade in/out
            coherently as they travel through the viewport edges. */}
        <CarouselContent className="-mx-1">
          {items.map((item, i) => (
            <CarouselItem
              key={i}
              className="basis-full pl-1 sm:basis-1/2 lg:basis-1/3"
            >
              <div className="h-full pb-2 pt-2">
                <TestimonialCard item={item} />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>

      {/* Glass timer pill — countdown text + progress fill, both driven by
          the real autoplay timer; freezes while paused (§3). */}
      <div
        role="timer"
        aria-label={t("autoplayTimer")}
        data-paused={!autoplayOn || undefined}
        className="mx-auto flex w-fit max-w-full items-center gap-3 rounded-full border border-border/60 bg-background/45 px-4 py-2 shadow-card backdrop-blur-md"
      >
        <span
          ref={countdownRef}
          aria-live="off"
          className={cn(
            "whitespace-nowrap text-xs font-bold tabular-nums",
            autoplayOn ? "text-gold" : "text-muted-foreground"
          )}
        >
          {t("timerPaused")}
        </span>
        <span
          aria-hidden="true"
          className="h-1 w-24 max-w-[40vw] overflow-hidden rounded-full bg-border/60"
        >
          <span
            ref={progressRef}
            className={cn(
              "block h-full w-full origin-left rounded-full bg-linear-to-r from-gold to-gold-soft rtl:origin-right",
              autoplayOn ? "opacity-100" : "opacity-40"
            )}
            style={{ transform: "scaleX(0)" }}
          />
        </span>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-3 sm:gap-4">
        <Button
          variant="outline"
          size="icon"
          aria-label={t("prev")}
          onClick={() => api?.scrollPrev()}
          className="size-11 rounded-full border-border/70 transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast"
        >
          <PrevIcon className="size-5" aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-2">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              data-mgb-dot=""
              onClick={() => api?.scrollTo(i)}
              aria-label={t("goToSlide", { index: i + 1 })}
              aria-current={i === selected}
              className={cn(
                "size-2 rounded-full transition-[background-color,box-shadow] duration-300 ease-smooth",
                i === selected
                  ? "bg-gold"
                  : "bg-border hover:bg-gold/50"
              )}
            />
          ))}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={t("next")}
          onClick={() => api?.scrollNext()}
          className="size-11 rounded-full border-border/70 transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast"
        >
          <NextIcon className="size-5" aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={autoplayLabel}
          aria-pressed={autoplayOn}
          onClick={() => setAutoplayOn((v) => !v)}
          className="size-11 rounded-full border-border/70 transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast"
        >
          <PauseIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
