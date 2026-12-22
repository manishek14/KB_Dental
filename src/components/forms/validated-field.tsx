"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

/**
 * Shared validated field (owner round §2) — the ONE validation-UX component
 * for screens that do not run react-hook-form (newsletter, review form,
 * admin editors): validate on blur AND on change (debounced), show a clear
 * red error DIRECTLY under the field, clear it when valid, and keep the
 * error accessible via aria-invalid + aria-describedby.
 *
 * react-hook-form screens keep the shadcn Form family (FormField/FormItem/
 * FormMessage) which already renders inline errors and wires the same
 * aria contract — this component only extends the pattern to plain forms,
 * it does not replace RHF anywhere.
 *
 * Error-visibility policy: an empty pristine field never yells — the error
 * appears after the first blur (or once typing starts and the value fails),
 * then clears live the moment the value becomes valid.
 */
export interface ValidatedFieldProps
  extends Omit<
    React.ComponentProps<"input">,
    "value" | "onChange" | "onBlur" | "size" | "ref"
  > {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** `string | null` contract: message = invalid, null = valid. */
  validate?: (value: string) => string | null;
  /** Debounce for change-event validation (default 300ms). */
  debounceMs?: number;
  /** Render a Textarea instead of an Input. */
  multiline?: boolean;
  rows?: number;
  /** Leading decorative icon (inside a relative wrapper, like the auth forms). */
  startIcon?: React.ReactNode;
  /** Optional static hint shown under the field when there is no error. */
  hint?: string;
  /** Extra blur callback (the component handles touched/validation itself). */
  onFieldBlur?: () => void;
  labelClassName?: string;
}

export function ValidatedField({
  label,
  value,
  onValueChange,
  validate,
  debounceMs = 300,
  multiline = false,
  rows = 4,
  startIcon,
  hint,
  onFieldBlur,
  id,
  className,
  labelClassName,
  ...inputProps
}: ValidatedFieldProps) {
  const reactId = React.useId();
  const inputId = id ?? `vf-${reactId}`;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const [touched, setTouched] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const runValidation = React.useCallback(
    (nextValue: string) => {
      if (!validate) return;
      const message = validate(nextValue);
      // A pristine empty field stays quiet until the first blur.
      if (message && !touched && nextValue.trim().length === 0) {
        setError(null);
        return;
      }
      setError(message);
    },
    [validate, touched]
  );

  React.useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Element-agnostic handlers: one contract for both Input and Textarea.
  const handleChange = (event: React.ChangeEvent<FieldElement>) => {
    const next = event.target.value;
    onValueChange(next);
    if (!validate) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => runValidation(next), debounceMs);
  };

  const handleBlur = (event: React.FocusEvent<FieldElement>) => {
    setTouched(true);
    onFieldBlur?.();
    // Flush immediately on blur — no debounce tail.
    if (timer.current) clearTimeout(timer.current);
    runValidation(event.target.value);
  };

  const describedBy = [error ? errorId : null, !error && hint ? hintId : null]
    .filter(Boolean)
    .join(" ");

  // The props interface is shaped after <input> (the common case). For the
  // Textarea branch the same passthrough set is reused element-agnostically —
  // one deliberate cast here instead of a duplicated, drifting prop type;
  // only value/onChange/onBlur/aria are retyped, the rest pass through.
  const textareaPassthrough =
    inputProps as unknown as React.TextareaHTMLAttributes<HTMLTextAreaElement>;

  const control = multiline ? (
    <Textarea
      id={inputId}
      value={value}
      onChange={handleChange}
      onBlur={handleBlur}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
      rows={rows}
      className={className}
      {...textareaPassthrough}
    />
  ) : startIcon ? (
    <div className="relative" dir={inputProps.dir}>
      <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
        {startIcon}
      </span>
      <Input
        id={inputId}
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn("ps-10", className)}
        {...inputProps}
      />
    </div>
  ) : (
    <Input
      id={inputId}
      value={value}
      onChange={handleChange}
      onBlur={handleBlur}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
      className={className}
      {...inputProps}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId} className={labelClassName}>
        {label}
      </Label>
      {control}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-destructive"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
