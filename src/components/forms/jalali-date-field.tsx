"use client";

/**
 * JalaliDateField — the project's single wrapper around the irani-calendar
 * package (owner round: full calendar refactor onto
 * https://github.com/mahdiAsadollahi/irani-calendar).
 *
 * Contract (kept identical to the old react-multi-date-picker integration so
 * neither the booking form nor the Orchard API contract changes):
 *   value    — ISO Gregorian "YYYY-MM-DD" (or "" when empty)
 *   onChange — ISO Gregorian "YYYY-MM-DD" (or "" when the user clears)
 *
 * Jalali→Gregorian conversion happens in EXACTLY ONE place: react-date-object
 * (the conversion utility the site already ships; the package's own
 * outputFormat="gregorian" output feeds the same wire format). No date math
 * of ours anywhere.
 *
 * Closed days (Fridays + official holidays from /api/holidays) are DEAD IN
 * THE GRID — owner hotfix §3B: red + unclickable BEFORE any click, no
 * click-then-toast flow. The package has no per-cell hook, so a
 * MutationObserver pass (scoped to this wrapper's own DOM, no fork) marks
 * every rendered day cell whose ISO date is blocked with
 * .clinic-jalali-blocked (red tint + pointer-events:none + aria-disabled +
 * holiday-name tooltip). Fridays keep the instant nth-child(7n) red overlay
 * for first paint. The onChange interception below stays purely as
 * belt-and-suspenders for the two paths the DOM pass cannot reach (the
 * package's «امروز» shortcut; a date turning blocked while selected) — it is
 * NOT the primary UX anymore. The slots API + zod schema still reject closed
 * days server-side — this field is UX, not the security boundary.
 *
 * MODES (owner round §1 — admin «ایجاد مطلب جدید» must NOT block Fridays):
 *   mode="booking" (default) — the PATIENT appointment calendar. Fridays +
 *     official holidays render red + non-selectable (closed-day disable above
 *     + the .clinic-jalali-booking CSS class drives the Friday-column paint).
 *   mode="publish"  — admin content publish date (news / services / doctors /
 *     gallery editors). EVERY calendar day is selectable: an admin may
 *     schedule publishing on any day, Fridays and holidays included. The
 *     blocked-cell DOM pass and the Friday-column CSS are both OFF.
 * The mode is explicit at every call site so no consumer inherits the wrong
 * behaviour by accident.
 *
 * Overflow (owner hotfix §3A/§7): the popup opens DOWN by default and FLIPS
 * UP when the field sits near the bottom of its scroll container (booking
 * dialog, panel dialog) — measured against the nearest overflow ancestor,
 * viewport as fallback. Horizontally it is clamped back inside the viewport
 * with a computed shift (RTL/LTR agnostic). A global max-height + internal
 * scroll keeps the surface inside dialogs even when neither direction fits.
 * No layout jump: the popup is absolutely positioned and never reflows the
 * form.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import IraniCalendar from "irani-calendar";
import "irani-calendar/src/JalaliDatePicker.js.css";
import DateObject from "react-date-object";
import gregorianEn from "react-date-object/locales/gregorian_en";
import gregorian from "react-date-object/calendars/gregorian";
import persian from "react-date-object/calendars/persian";
import { cn } from "@/lib/utils";

/** ISO "YYYY-MM-DD" → Jalali "YYYY/MM/DD" (Latin digits — the package parses Latin only). */
function isoToJalali(iso: string): string {
  return new DateObject({ date: iso, format: "YYYY-MM-DD" })
    .convert(persian, gregorianEn)
    .format("YYYY/MM/DD");
}

/** Jalali (y, m, d) → ISO "YYYY-MM-DD" — the same react-date-object path. */
function jalaliToIso(jy: number, jm: number, jd: number): string {
  return new DateObject({ calendar: persian, year: jy, month: jm, day: jd })
    .convert(gregorian, gregorianEn)
    .format("YYYY-MM-DD");
}

/** The package's fixed month-name row — name → month number. */
const JALALI_MONTH_NAMES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export interface JalaliDateFieldProps {
  /** ISO Gregorian "YYYY-MM-DD" or empty. */
  value?: string | null;
  /** Emits ISO Gregorian "YYYY-MM-DD", or "" when cleared. */
  onChange: (iso: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Earliest selectable day, ISO Gregorian. */
  minDateIso?: string;
  /** Latest selectable day, ISO Gregorian. */
  maxDateIso?: string;
  className?: string;
  /** Accessible name for the field group (the package's input is internal). */
  "aria-label"?: string;
  /** Return true to forbid picking this ISO day (holiday / clinic closure). */
  isBlockedIso?: (iso: string) => boolean;
  /** Localized message shown when a blocked day is picked. */
  getBlockedMessage?: (iso: string) => string | undefined;
  /**
   * Owner round §9 — fired when the VISIBLE (year, month) of the popup
   * changes (month navigation), so the form can lazy-fetch that month's
   * holiday scope from /api/holidays (cached by year/month).
   */
  onVisibleMonthChange?: (jy: number, jm: number) => void;
  showTodayButton?: boolean;
  showClearButton?: boolean;
  /**
   * Owner round §1 — "booking" (default): Fridays + official holidays red +
   * non-selectable (patient appointment calendar). "publish": EVERY day
   * selectable (admin content publish date — admins may schedule on any
   * calendar day). Only "booking" applies the closed-day disable + red
   * styling.
   */
  mode?: "booking" | "publish";
}

export function JalaliDateField({
  value,
  onChange,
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
  mode = "booking",
}: JalaliDateFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [blockedAttempt, setBlockedAttempt] = useState(0);
  const [prevValue, setPrevValue] = useState(value);
  if (prevValue !== value) {
    // Parent-driven value change (form.reset() after booking, edit preset):
    // clear the stale warning during render (react.dev "adjusting state
    // when a prop changes"). A blocked pick keeps its warning because the
    // value itself never changed in that case.
    setPrevValue(value);
    setBlockedMessage(null);
  }

  // Latest-callback refs: the parents pass fresh inline closures every
  // render; keeping them in refs lets the observer effect subscribe ONCE.
  // (React docs: refs are written in effects, never during render.)
  const isBlockedRef = useRef(isBlockedIso);
  const blockedMessageRef = useRef(getBlockedMessage);
  const visibleMonthRef = useRef<{ jy: number; jm: number } | null>(null);
  const onVisibleMonthChangeRef = useRef(onVisibleMonthChange);
  useEffect(() => {
    isBlockedRef.current = isBlockedIso;
    blockedMessageRef.current = getBlockedMessage;
    onVisibleMonthChangeRef.current = onVisibleMonthChange;
  }, [isBlockedIso, getBlockedMessage, onVisibleMonthChange]);

  /** Publish mode (owner round §1): no closed-day concept — the DOM pass
   *  never marks (and never has to unmark) any cell, every day is pickable. */
  const bookingMode = mode === "booking";

  const handlePick = (iso: string) => {
    if (!iso) {
      setBlockedMessage(null);
      onChange("");
      return;
    }
    if (bookingMode && isBlockedRef.current?.(iso)) {
      // Belt-and-suspenders only (the grid cells are already dead): covers
      // the package's «امروز» shortcut and a date turning blocked while
      // selected. The remount key re-seeds the package display from the
      // (unchanged) form value, so the rejected day never sticks.
      setBlockedMessage(blockedMessageRef.current?.(iso) ?? null);
      setBlockedAttempt((n) => n + 1);
      return; // never written into the form
    }
    setBlockedMessage(null);
    onChange(iso);
  };

  /**
   * DOM pass 1 — dead-in-the-grid closed days. Reads the visible Jalali
   * year/month from the popup header, walks every rendered day cell, and
   * marks the blocked ones (holidays + Fridays via the shared predicate)
   * red + unclickable BEFORE any interaction.
   */
  const applyBlockedCells = useCallback(() => {
    if (!bookingMode) return; // publish mode: every day selectable (§1)
    const root = rootRef.current;
    if (!root) return;
    const grid = root.querySelector<HTMLElement>(".calendar-grid");
    if (!grid) return; // popup closed — nothing to mark
    const popup = root.querySelector<HTMLElement>(".calendar-popup");
    const jy = parseInt(
      popup?.querySelector<HTMLElement>(".year-selector")?.textContent ?? "",
      10
    );
    const jm =
      JALALI_MONTH_NAMES.indexOf(
        (popup?.querySelector<HTMLElement>(".month-selector")?.textContent ?? "").trim()
      ) + 1;
    if (!jy || !jm) return;

    // Owner round §9 — notify the form of the visible (year, month) so it
    // can lazy-fetch that month's holiday scope (ref-guarded: one fire per
    // actual month change, not per DOM pass).
    if (
      visibleMonthRef.current?.jy !== jy ||
      visibleMonthRef.current?.jm !== jm
    ) {
      visibleMonthRef.current = { jy, jm };
      onVisibleMonthChangeRef.current?.(jy, jm);
    }

    const cells = grid.querySelectorAll<HTMLElement>(".calendar-day-cell");
    cells.forEach((cell) => {
      // Reset first: React reuses nodes across month navigation, so a class
      // left from the previous month must not leak onto the new cells.
      cell.classList.remove("clinic-jalali-blocked");
      cell.removeAttribute("aria-disabled");
      cell.removeAttribute("title");
      const day = parseInt(cell.textContent ?? "", 10);
      if (!day) return;
      const iso = jalaliToIso(jy, jm, day);
      if (!isBlockedRef.current?.(iso)) return;
      cell.classList.add("clinic-jalali-blocked");
      cell.setAttribute("aria-disabled", "true");
      const message = blockedMessageRef.current?.(iso);
      if (message) cell.setAttribute("title", message);
    });
  }, [bookingMode]);

  /**
   * DOM pass 2 — keep the popup inside its scroll container / the viewport.
   * Chooses the side with room (flips ABOVE the field when below is tight,
   * measured against the nearest overflow ancestor so it also works inside
   * the booking/panel dialogs) and HARD-CLAMPS the popup height to the
   * chosen side's available space — when neither side fits the full popup,
   * the larger side wins and the popup scrolls internally (max-height +
   * overflow-y on .calendar-popup). Horizontally it is shifted back inside
   * the viewport when the anchor would push it out (RTL/LTR agnostic).
   */
  const applyPlacement = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const popup = root.querySelector<HTMLElement>(".calendar-popup");
    if (!popup) {
      root.classList.remove("clinic-jalali-flip");
      return;
    }
    // Nearest scrollable ancestor (the booking/panel dialog), viewport fallback.
    let container: HTMLElement | null = root.parentElement;
    while (container) {
      const style = window.getComputedStyle(container);
      if (/(auto|scroll)/.test(style.overflowY)) break;
      container = container.parentElement;
    }
    const fieldRect = root.getBoundingClientRect();
    const containerRect = container?.getBoundingClientRect();
    const containerTop = containerRect ? containerRect.top : 0;
    const containerBottom = containerRect
      ? containerRect.bottom
      : window.innerHeight;
    const GAP = 8;
    const spaceBelow = containerBottom - fieldRect.bottom - GAP;
    const spaceAbove = fieldRect.top - containerTop - GAP;
    // NATURAL content height (scrollHeight), not the currently clamped
    // offsetHeight — measuring the clamped height feeds back into the next
    // pass and oscillates the flip decision. scrollHeight stays constant,
    // so the decision (and the clamp) settles deterministically.
    const popupH = popup.scrollHeight;
    const fitsBelow = popupH <= spaceBelow;
    const fitsAbove = popupH <= spaceAbove;
    // Flip when below is tight AND above is at least as good — equality
    // resolves upward because the field's caption column sits below it.
    const shouldFlip =
      !fitsBelow && (fitsAbove || spaceAbove > spaceBelow);
    root.classList.toggle("clinic-jalali-flip", shouldFlip);
    // Hard clamp: the open surface never exceeds the side it opened on.
    const clamp = Math.max(
      200,
      Math.floor(shouldFlip ? spaceAbove : Math.max(spaceBelow, 200))
    );
    if (popup.style.maxHeight !== `${clamp}px`) {
      popup.style.maxHeight = `${clamp}px`;
    }

    // Horizontal clamp — computed from the REAL rects, direction-agnostic.
    popup.style.transform = "";
    const popupRect = popup.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    let dx = 0;
    if (popupRect.left < pad) dx = pad - popupRect.left;
    else if (popupRect.right > vw - pad) dx = vw - pad - popupRect.right;
    if (dx) popup.style.transform = `translateX(${Math.round(dx)}px)`;
  }, []);

  // The package owns its open/close/month-nav state; the observer is the
  // only fork-free hook into "the grid just changed". Debounced to one pass
  // per frame. Scroll (capture: also fires for dialog/panel scroll
  // containers) and resize re-run the same pass so a popup that opened over
  // moving content re-clamps to wherever the field actually ended up.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        applyBlockedCells();
        applyPlacement();
      });
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [applyBlockedCells, applyPlacement]);

  return (
    <div
      ref={rootRef}
      aria-label={ariaLabel}
      className={cn("clinic-jalali", bookingMode && "clinic-jalali-booking", className)}
    >
      {/* key={value}: the package seeds its internal display state once from
          the value prop (no prop→state sync), so a parent-driven value change
          remounts it with the fresh value. User picks already close the
          popup, so the remount is invisible. */}
      <IraniCalendar
        key={`${value ?? ""}|${blockedAttempt}`}
        value={value ? isoToJalali(value) : ""}
        onChange={handlePick}
        placeholder={placeholder}
        disabled={disabled}
        minDate={minDateIso ? isoToJalali(minDateIso) : null}
        maxDate={maxDateIso ? isoToJalali(maxDateIso) : null}
        showTodayButton={showTodayButton}
        showClearButton={showClearButton}
        outputFormat="gregorian"
      />
      {blockedMessage ? (
        <p aria-live="polite" className="clinic-jalali-warning">
          {blockedMessage}
        </p>
      ) : null}
    </div>
  );
}
