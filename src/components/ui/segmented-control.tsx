"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * iOS-style segmented control (project SegmentedControl).
 *
 * Replaces the glisse tab-bar/segmented usage in this app: glisse's thumb
 * spring positions the selection at `index * slot` left-to-right, while RTL
 * flex lays tabs right-to-left — on this Persian site the thumb landed under
 * the WRONG tab. This component positions the thumb with a framer-motion
 * `layoutId` layout animation, which measures the real rendered box and is
 * therefore direction-agnostic by construction (RTL-safe).
 *
 * Two ARIA variants:
 *  - "tabs":   role=tablist > role=tab + aria-selected (roving tabindex,
 *              horizontal arrow-key navigation per the WAI-ARIA tabs pattern)
 *  - "radio":  role=radiogroup > role=radio + aria-checked (arrow keys move
 *              the checked item, as iOS's segmented control does)
 *
 * The thumb slides with a spring (250-350ms). `onSettled` (optional) fires
 * after the slide animation completes so consumers can defer dependent
 * updates (e.g. list filtering) until the selection has visually settled.
 */

export interface SegmentedOption<V extends string = string> {
  value: V;
  label: React.ReactNode;
  /** Optional icon rendered above the label (tab bars) or before it. */
  icon?: React.ReactNode;
}

interface SegmentedControlProps<V extends string = string> {
  options: SegmentedOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  ariaLabel: string;
  variant: "tabs" | "radio";
  /** Fires after the thumb finishes sliding to the new selection. */
  onSettled?: (value: V) => void;
  size?: "sm" | "md";
  className?: string;
  layoutId: string;
}

const SPRING_TRANSITION = {
  type: "spring" as const,
  duration: 0.3,
  bounce: 0.18,
};

function SegmentedControlInner<V extends string = string>(
  {
    options,
    value,
    onValueChange,
    ariaLabel,
    variant,
    onSettled,
    size = "md",
    className,
    layoutId,
  }: SegmentedControlProps<V>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const reduceMotion = useReducedMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const dirRef = React.useRef<"ltr" | "rtl">("ltr");

  React.useEffect(() => {
    const el = rootRef.current;
    if (el) dirRef.current = getComputedStyle(el).direction === "rtl" ? "rtl" : "ltr";
  });

  const selected = options.findIndex((option) => option.value === value);
  const count = options.length;

  /* Roving tabindex + arrow-key navigation (direction-mapped for RTL). */
  const focusAndSelect = (next: number) => {
    const option = options[next];
    if (option) {
      onValueChange(option.value);
      const tabEl = rootRef.current?.querySelectorAll<HTMLButtonElement>(
        "[data-segment]",
      )[next];
      tabEl?.focus();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (selected < 0) return;
    const rtl = dirRef.current === "rtl";
    /* ArrowRight follows the visual direction: next DOM index in LTR,
       previous in RTL. */
    const step = rtl ? -1 : 1;
    switch (event.key) {
      case "ArrowRight":
        focusAndSelect((selected + step + count) % count);
        break;
      case "ArrowLeft":
        focusAndSelect((selected - step + count) % count);
        break;
      case "Home":
        focusAndSelect(0);
        break;
      case "End":
        focusAndSelect(count - 1);
        break;
    }
  };

  const handleSelect = (option: SegmentedOption<V>, index: number) => {
    if (option.value === value) return;
    onValueChange(option.value);
    /* Move roving focus with selection for keyboard users. */
    const tabEl =
      rootRef.current?.querySelectorAll<HTMLButtonElement>("[data-segment]")[index];
    tabEl?.focus();
  };

  const settledTimeout = React.useRef<number | null>(null);
  const scheduleSettled = (next: V) => {
    if (!onSettled) return;
    if (settledTimeout.current) window.clearTimeout(settledTimeout.current);
    settledTimeout.current = window.setTimeout(
      () => onSettled(next),
      reduceMotion ? 60 : 320,
    );
  };

  React.useEffect(() => {
    return () => {
      if (settledTimeout.current) window.clearTimeout(settledTimeout.current);
    };
  }, []);

  const isTabs = variant === "tabs";

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }}
      role={isTabs ? "tablist" : "radiogroup"}
      aria-label={ariaLabel}
      data-size={size}
      className={cn(
        "relative inline-flex items-stretch rounded-full border border-border/60 bg-card/70 p-1 shadow-sm backdrop-blur-xl",
        size === "sm" ? "gap-0.5" : "gap-1",
        className,
      )}
    >
      {options.map((option, index) => {
        const isSelected = index === selected;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            data-segment=""
            data-selected={isSelected ? "" : undefined}
            role={isTabs ? "tab" : "radio"}
            aria-selected={isTabs ? isSelected : undefined}
            aria-checked={!isTabs ? isSelected : undefined}
            tabIndex={isSelected || (selected < 0 && index === 0) ? 0 : -1}
            id={isTabs ? `${layoutId}-tab-${option.value}` : undefined}
            aria-controls={isTabs ? `${layoutId}-panel-${option.value}` : undefined}
            onClick={() => handleSelect(option, index)}
            onKeyDown={handleKeyDown}
            className={cn(
              "relative z-10 flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-full outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring/60",
              size === "sm"
                ? "gap-1 px-3 py-1.5 text-xs"
                : "gap-1.5 px-4 py-2 text-sm",
              isSelected
                ? "font-bold text-primary-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {isSelected && (
              <motion.span
                layoutId={`${layoutId}-thumb`}
                transition={reduceMotion ? { duration: 0 } : SPRING_TRANSITION}
                onAnimationComplete={() => scheduleSettled(option.value)}
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-full bg-primary shadow-md"
              />
            )}
            {Icon && (
              <span className="shrink-0 [&_svg]:size-4" aria-hidden="true">
                {Icon}
              </span>
            )}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const SegmentedControl = React.forwardRef(SegmentedControlInner) as
  <V extends string = string>(
    props: SegmentedControlProps<V> & {
      ref?: React.Ref<HTMLDivElement>;
    },
  ) => React.ReactElement;
