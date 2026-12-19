"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * iOS-size switch (UIKit UISwitch): 51×31 track, 27 thumb, 20px travel.
 *
 * Why a project switch instead of glisse's: the settings view's switch must
 * (a) read at iOS dimensions on mobile AND desktop (glisse's is ~62×26 and
 * too wide on phones), (b) be gold when ON and neutral grey when OFF on the
 * Banafsheh palette, and (c) keep the thumb direction correct under RTL —
 * the thumb travels toward the logical end via inset-inline-start + a
 * direction-aware transform, so in RTL the ON thumb lands at the LEFT edge,
 * exactly like UISwitch in an RTL locale.
 *
 * The parent owns state (single source): this component is fully controlled,
 * reports one onCheckedChange per interaction, and exposes `pending` so the
 * parent can ignore duplicate events while a commit is in flight.
 */

export interface IosSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Commit in flight — dims slightly and blocks re-entry clicks. */
  pending?: boolean;
  ariaLabel: string;
  className?: string;
}

export const IosSwitch = React.forwardRef<HTMLButtonElement, IosSwitchProps>(
  function IosSwitch(
    { checked, onCheckedChange, disabled, pending, ariaLabel, className },
    forwardedRef,
  ) {
    const handleClick = () => {
      if (disabled || pending) return; // ignore duplicate events while pending
      onCheckedChange(!checked);
    };

    return (
      <button
        ref={forwardedRef}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        aria-busy={pending || undefined}
        data-checked={checked ? "" : undefined}
        data-pending={pending ? "" : undefined}
        disabled={disabled}
        onClick={handleClick}
        className={cn(
          "ios-switch relative inline-flex shrink-0 cursor-pointer items-center rounded-full outline-none transition-opacity duration-150 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          pending && "opacity-80",
          className,
        )}
        style={{ width: 51, height: 31 }}
      >
        <span
          aria-hidden="true"
          data-checked={checked ? "" : undefined}
          className={cn(
            "absolute inset-0 rounded-full transition-colors duration-200",
            "ios-switch-track",
          )}
        />
        <span
          aria-hidden="true"
          data-checked={checked ? "" : undefined}
          className="ios-switch-thumb absolute top-[2px] size-[27px] rounded-full"
        />
      </button>
    );
  },
);
