/**
 * irani-calendar ships plain JS only (no .d.ts). This mirrors the exact
 * public props of JalaliDatePicker v1.0.2 (owner round: calendar refactor
 * onto https://github.com/mahdiAsadollahi/irani-calendar).
 *
 * value/minDate/maxDate are Jalali "YYYY/MM/DD" strings; onChange emits
 * "YYYY/MM/DD" when outputFormat is "jalali" (default) or ISO "YYYY-MM-DD"
 * when outputFormat is "gregorian".
 */
declare module "irani-calendar" {
  import type { ComponentType } from "react";

  export interface IraniCalendarProps {
    value?: string;
    onChange?: (date: string) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    minDate?: string | null;
    maxDate?: string | null;
    showTodayButton?: boolean;
    showClearButton?: boolean;
    outputFormat?: "jalali" | "gregorian";
  }

  const IraniCalendar: ComponentType<IraniCalendarProps>;
  export default IraniCalendar;
}
