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
 * Jalali→Gregorian conversion happens in EXACTLY ONE place: the package's
 * own outputFormat="gregorian" output (no date math of ours anywhere).
 * Gregorian→Jalali (display + min/max anchors) uses react-date-object, the
 * conversion utility the site already ships.
 *
 * Closed days (Fridays + official holidays from /api/holidays) are handled
 * without reintroducing any per-day hacks on the picker itself:
 *   - Fridays are the 7th column of the package's 7-column auto-placed grid,
 *     muted and unclickable via a scoped CSS overlay (nth-child(7n));
 *   - holidays (the package has no per-cell hook) are intercepted in
 *     onChange: a blocked pick shows the registry's name and is never
 *     written into the form. The slots API + zod schema still reject closed
 *     days server-side — this field is UX, not the security boundary.
 */

import { useState } from "react";
import IraniCalendar from "irani-calendar";
import "irani-calendar/src/JalaliDatePicker.js.css";
import DateObject from "react-date-object";
import gregorianEn from "react-date-object/locales/gregorian_en";
import persian from "react-date-object/calendars/persian";
import { cn } from "@/lib/utils";

/** ISO "YYYY-MM-DD" → Jalali "YYYY/MM/DD" (Latin digits — the package parses Latin only). */
function isoToJalali(iso: string): string {
  return new DateObject({ date: iso, format: "YYYY-MM-DD" })
    .convert(persian, gregorianEn)
    .format("YYYY/MM/DD");
}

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
  showTodayButton?: boolean;
  showClearButton?: boolean;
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
  showTodayButton = false,
  showClearButton = true,
}: JalaliDateFieldProps) {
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

  const handlePick = (iso: string) => {
    if (!iso) {
      setBlockedMessage(null);
      onChange("");
      return;
    }
    if (isBlockedIso?.(iso)) {
      setBlockedMessage(getBlockedMessage?.(iso) ?? null);
      // The package writes the pick into its own display state before
      // calling onChange — bumping the remount key re-seeds its display
      // from the (unchanged) form value, so the rejected day never sticks.
      setBlockedAttempt((n) => n + 1);
      return; // never written into the form
    }
    setBlockedMessage(null);
    onChange(iso);
  };

  return (
    <div aria-label={ariaLabel} className={cn("clinic-jalali", className)}>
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
