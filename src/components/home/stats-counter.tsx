"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type StatKey = "patients" | "experience" | "specialists" | "satisfaction";

const statValues: Record<StatKey, number> = {
  patients: 12000,
  experience: 15,
  specialists: 8,
  satisfaction: 98,
};

const statSuffixKeys: Record<StatKey, "plus" | "percent" | "none"> = {
  patients: "plus",
  experience: "plus",
  specialists: "none",
  satisfaction: "percent",
};

/**
 * Animated count-up number that starts when it scrolls into view.
 * Numbers are localized (Persian / Arabic-Indic digits included).
 */
function StatItem({ statKey, delay }: { statKey: StatKey; delay: number }) {
  const t = useTranslations("home.stats");
  const ts = useTranslations("home.statsSuffix");
  const locale = useLocale();
  const target = statValues[statKey];
  const suffix = ts(statSuffixKeys[statKey]);

  const [display, setDisplay] = useState("0");
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const formatter = new Intl.NumberFormat(locale);

    const run = () => {
      if (started.current) return;
      started.current = true;

      const duration = 1800;
      const start = performance.now() + delay;

      const tick = (now: number) => {
        const elapsed = Math.max(0, now - start);
        const progress = Math.min(1, elapsed / duration);
        // easeOutCubic for a graceful landing
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(formatter.format(Math.round(target * eased)));
        if (progress < 1) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    };

    if (typeof IntersectionObserver === "undefined") {
      run();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            run();
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.4 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target, locale, delay]);

  return (
    <div
      ref={ref}
      className="flex flex-col items-center gap-1.5 px-4 py-6 text-center"
    >
      <span
        className={cn(
          "text-3xl font-extrabold tracking-tight text-gold sm:text-4xl"
        )}
      >
        {display}
        <span aria-hidden="true">{suffix}</span>
      </span>
      <span className="text-sm text-muted-foreground">{t(`${statKey}.label`)}</span>
    </div>
  );
}

export function StatsBand() {
  const keys: StatKey[] = ["patients", "experience", "specialists", "satisfaction"];
  return (
    <div className="grid grid-cols-2 rounded-card border border-border/60 bg-card/60 shadow-soft backdrop-blur-sm sm:grid-cols-4">
      {keys.map((key, i) => (
        <StatItem key={key} statKey={key} delay={i * 150} />
      ))}
    </div>
  );
}
