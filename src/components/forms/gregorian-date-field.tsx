"use client";

/**
 * GregorianDateField — the non-fa counterpart of JalaliDateField
 * (owner round 2026-12-30 §3B).
 *
 * Contract (identical to JalaliDateField so the booking form can swap the
 * two without touching the Orchard API contract):
 *   value    — ISO Gregorian "YYYY-MM-DD" (or "" when empty)
 *   onChange — ISO Gregorian "YYYY-MM-DD" (or "" when cleared)
 *
 * locale === "fa" keeps the irani-calendar (Jalali) picker; en | ar | de get
 * THIS Gregorian month grid with month names + weekday labels in the active
 * locale and the appropriate week start (en: Sunday, de: Monday, ar:
 * Saturday).
 *
 * CRITICAL (owner requirement): the blocked-day registry is keyed by ISO
 * Gregorian dates, so Fridays AND official Iranian holidays block the
 * equivalent Gregorian cells directly — 16 Dey ≈ 6 January renders red +
 * unselectable here with the same predicate the Jalali picker uses. The
 * slots API + zod schema reject the same dates server-side; this field is
 * UX, not the security boundary.
 *
 * The grid renders inline (no third-party picker, no DOM pass needed): the
 * blocked predicate runs during render, so blocked cells are dead BEFORE any
 * click — no MutationObserver required.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Week start per locale (JS getDay indices). */
const WEEK_START: Record<string, number> = { en: 0, de: 1, ar: 6 };

/** ISO "YYYY-MM-DD" -> UTC midnight (never local-time shifted). */
function utcOf(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function isoOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export interface GregorianDateFieldProps {
  /** ISO Gregorian "YYYY-MM-DD" or empty. */
  value?: string | null;
  /** Emits ISO Gregorian "YYYY-MM-DD", or "" when cleared. */
  onChange: (iso: string) => void;
  /** Active next-intl locale (drives month/weekday labels + week start). */
  locale: string;
  placeholder?: string;
  disabled?: boolean;
  /** Earliest selectable day, ISO Gregorian. */
  minDateIso?: string;
  /** Latest selectable day, ISO Gregorian. */
  maxDateIso?: string;
  className?: string;
  "aria-label"?: string;
  /** Return true to forbid picking this ISO day (holiday / clinic closure). */
  isBlockedIso?: (iso: string) => boolean;
  /** Localized message shown when a blocked day is picked. */
  getBlockedMessage?: (iso: string) => string | undefined;
  /**
   * Fired when the visible (gregorian year, month 1-12) changes (month
   * navigation) so the parent can lazy-fetch that month's holiday scope.
   * The parent converts to the Jalali (year, month) the /api/holidays
   * contract expects — one conversion path, no second engine.
   */
  onVisibleMonthChange?: (gy: number, gm: number) => void;
  showTodayButton?: boolean;
  showClearButton?: boolean;
}

export function GregorianDateField({
  value,
  onChange,
  locale,
  placeholder,
  disabled,
  minDateIso,
  maxDateIso,
  className,
  "aria-label": ariaLabel,
  isBlockedIso,
  getBlockedMessage,
  onVisibleMonthChange,
  showTodayButton = false,
  showClearButton = true,
}: GregorianDateFieldProps) {
  const t = useTranslations("appointment");
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [prevValue, setPrevValue] = useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    setBlockedMessage(null);
  }

  // Visible month state: (year, month 1-12), seeded from the value (or today).
  const todayIso = isoOf(new Date());
  const initial = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? utcOf(value) : utcOf(todayIso);
  const [view, setView] = useState(() => ({
    y: initial.getUTCFullYear(),
    m: initial.getUTCMonth() + 1,
  }));

  // Latest-callback refs (the parent passes fresh inline closures per render).
  const isBlockedRef = useRef(isBlockedIso);
  const blockedMessageRef = useRef(getBlockedMessage);
  const visibleMonthRef = useRef<{ gy: number; gm: number } | null>(null);
  const onVisibleMonthChangeRef = useRef(onVisibleMonthChange);
  useEffect(() => {
    isBlockedRef.current = isBlockedIso;
    blockedMessageRef.current = getBlockedMessage;
    onVisibleMonthChangeRef.current = onVisibleMonthChange;
  }, [isBlockedIso, getBlockedMessage, onVisibleMonthChange]);

  const notifyVisibleMonth = (gy: number, gm: number) => {
    if (
      visibleMonthRef.current?.gy !== gy ||
      visibleMonthRef.current?.gm !== gm
    ) {
      visibleMonthRef.current = { gy, gm };
      onVisibleMonthChangeRef.current?.(gy, gm);
    }
  };

  // Close on outside interaction / Escape (popup is inline, no portal).
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const weekStart = WEEK_START[locale] ?? 1;

  // Localized month title + weekday header row.
  const monthTitle = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale === "fa" ? "en" : locale, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(view.y, view.m - 1, 1)));
    } catch {
      return `${view.y}-${String(view.m).padStart(2, "0")}`;
    }
  }, [locale, view.y, view.m]);

  const weekdayLabels = useMemo(() => {
    // Header always starts at the locale's week start.
    const base = new Date(Date.UTC(2023, 0, 1)); // 2023-01-01 was a Sunday
    const startOffset = weekStart; // days after Sunday
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(base, startOffset + i);
      try {
        return new Intl.DateTimeFormat(locale === "fa" ? "en" : locale, {
          weekday: "short",
          timeZone: "UTC",
        }).format(d);
      } catch {
        return "";
      }
    });
  }, [locale, weekStart]);

  // The 6x7 grid for the visible month.
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m - 1, 1));
    const daysInMonth = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
    const lead = (first.getUTCDay() - weekStart + 7) % 7;
    const grid: (Date | null)[] = Array.from({ length: lead }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      grid.push(new Date(Date.UTC(view.y, view.m - 1, day)));
    }
    while (grid.length % 7 !== 0) grid.push(null);
    return grid;
  }, [view.y, view.m, weekStart]);

  const isBeforeMin = (d: Date) => Boolean(minDateIso && isoOf(d) < minDateIso);
  const isAfterMax = (d: Date) => Boolean(maxDateIso && isoOf(d) > maxDateIso);

  const pick = (d: Date) => {
    const iso = isoOf(d);
    if (isBeforeMin(d) || isAfterMax(d)) return;
    if (isBlockedRef.current?.(iso)) {
      // Dead cells make this unreachable by click; it still guards the
      // «today» shortcut and a day turning blocked while selected.
      setBlockedMessage(blockedMessageRef.current?.(iso) ?? null);
      return;
    }
    setBlockedMessage(null);
    onChange(iso);
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    let y = view.y;
    let m = view.m + delta;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setView({ y, m });
    notifyVisibleMonth(y, m);
  };

  // Open the popup on the value's month, not a stale one.
  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const seed =
        value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? utcOf(value) : utcOf(todayIso);
      setView({ y: seed.getUTCFullYear(), m: seed.getUTCMonth() + 1 });
      notifyVisibleMonth(seed.getUTCFullYear(), seed.getUTCMonth() + 1);
    }
    setOpen((v) => !v);
  };

  const display = value
    ? (() => {
        try {
          return new Intl.DateTimeFormat(locale === "fa" ? "en" : locale, {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(utcOf(value));
        } catch {
          return value;
        }
      })()
    : "";

  const PrevIcon = locale === "ar" ? ChevronRight : ChevronLeft;
  const NextIcon = locale === "ar" ? ChevronLeft : ChevronRight;

  return (
    <div ref={rootRef} aria-label={ariaLabel} className={cn("relative", className)}>
      <button
        type="button"
        data-mgb=""
        onClick={toggleOpen}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex h-11 w-full items-center justify-between gap-2 rounded-input border border-border/70 bg-card/60 px-3 text-start text-sm backdrop-blur-sm transition-[border-color,background-color] duration-200 hover:border-gold/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={cn("truncate", !value && "text-muted-foreground")}>
          {display || placeholder || t("datePlaceholder")}
        </span>
        {value && showClearButton ? (
          <span
            role="button"
            tabIndex={0}
            aria-label={t("clearDate")}
            onClick={(event) => {
              event.stopPropagation();
              setBlockedMessage(null);
              onChange("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.stopPropagation();
                event.preventDefault();
                setBlockedMessage(null);
                onChange("");
              }
            }}
            className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className="absolute inset-x-0 top-full z-50 mt-2 rounded-card border border-border/70 bg-popover/95 p-3 shadow-card backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={t("prevMonth")}
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-gold"
            >
              <PrevIcon className="size-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-bold">{monthTitle}</span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={t("nextMonth")}
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-gold"
            >
              <NextIcon className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {weekdayLabels.map((label, i) => (
              <span
                key={`w-${i}`}
                className="pb-1 text-[11px] font-semibold text-muted-foreground"
              >
                {label}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`e-${i}`} aria-hidden="true" />;
              const iso = isoOf(d);
              // Render-time reads use the PROPS (current per render); the
              // refs are reserved for event handlers (react-hooks/refs).
              const blocked = Boolean(isBlockedIso?.(iso));
              const outOfRange = isBeforeMin(d) || isAfterMax(d);
              const selected = value === iso;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={blocked || outOfRange}
                  aria-disabled={blocked || outOfRange}
                  aria-pressed={selected}
                  title={
                    blocked
                      ? getBlockedMessage?.(iso) ?? t("closedDayHint")
                      : undefined
                  }
                  onClick={() => pick(d)}
                  className={cn(
                    "size-9 rounded-lg text-sm font-semibold transition-colors",
                    selected
                      ? "bg-gold text-gold-contrast shadow-gold"
                      : blocked || outOfRange
                        ? "cursor-not-allowed text-red-500/60 line-through opacity-60"
                        : "text-foreground hover:bg-gold/10 hover:text-gold",
                    isToday && !selected && "ring-1 ring-gold/50",
                    blocked && "text-red-500"
                  )}
                >
                  {d.getUTCDate()}
                </button>
              );
            })}
          </div>

          {showTodayButton ? (
            <button
              type="button"
              onClick={() => {
                if (isBlockedRef.current?.(todayIso)) {
                  setBlockedMessage(
                    blockedMessageRef.current?.(todayIso) ?? null
                  );
                  return;
                }
                setBlockedMessage(null);
                onChange(todayIso);
                setOpen(false);
              }}
              className="mt-2 w-full rounded-input border border-border/60 py-1.5 text-xs font-bold text-muted-foreground transition-colors hover:border-gold/50 hover:text-gold"
            >
              {t("today")}
            </button>
          ) : null}
        </div>
      ) : null}

      {blockedMessage ? (
        <p aria-live="polite" className="clinic-jalali-warning mt-1">
          {blockedMessage}
        </p>
      ) : null}
    </div>
  );
}
