"use client";

import { useEffect } from "react";

/**
 * Hotfix §8 — the doctor-detail «رزرو نوبت» CTA lands on the home booking
 * section, not just the top of the page.
 *
 * Cross-route hash navigation (Next.js App Router) reliably scrolls to TOP
 * — the `#appointment` fragment is ignored — so this controller, mounted on
 * the home page, completes the hop:
 *   1. when the page mounts with `#appointment` in the URL (or the hash
 *      arrives later via hashchange), it smooth-scrolls the booking section
 *      into view after the server-rendered content settles;
 *   2. it also relays the doctor preset the CTA stashed in sessionStorage
 *      («booking-preset-doctor», the Orchard doctorUserId) to the booking
 *      form via a DOM CustomEvent, then clears the stash — one-shot, no
 *      URL/searchParams plumbing, no layout shift.
 */
export function AppointmentAnchorController() {
  useEffect(() => {
    const settleAndScroll = () => {
      // Two frames + a beat: let the force-dynamic sections commit before
      // measuring the anchor position.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.setTimeout(() => {
            document
              .getElementById("appointment")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 120);
        });
      });
    };

    const relayPreset = () => {
      try {
        const preset = window.sessionStorage.getItem("booking-preset-doctor");
        if (!preset) return;
        window.sessionStorage.removeItem("booking-preset-doctor");
        window.dispatchEvent(
          new CustomEvent("booking:preset-doctor", { detail: preset })
        );
      } catch {
        // sessionStorage unavailable (privacy mode) — scroll still works.
      }
    };

    if (window.location.hash === "#appointment") {
      relayPreset();
      settleAndScroll();
    }

    const onHashChange = () => {
      if (window.location.hash === "#appointment") {
        relayPreset();
        settleAndScroll();
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return null;
}
