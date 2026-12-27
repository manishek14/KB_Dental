"use client";

import { useEffect } from "react";

/**
 * Hotfix §8 + owner round §7 — the doctor-detail «رزرو نوبت» CTA and the
 * services-grid «رزرو این خدمت» CTA land on the home booking section, not
 * just the top of the page, with the clicked entity PRE-SELECTED in the
 * booking form.
 *
 * Cross-route hash navigation (Next.js App Router) reliably scrolls to TOP
 * — the `#appointment` fragment is ignored — so this controller, mounted on
 * the home page, completes the hop:
 *   1. when the page mounts with `#appointment` in the URL (or the hash
 *      arrives later via hashchange), it smooth-scrolls the booking section
 *      into view after the server-rendered content settles;
 *   2. it also relays the presets the CTAs stashed in sessionStorage
 *      («booking-preset-doctor» = Orchard doctorUserId,
 *       «booking-preset-service» = Orchard contentItemId) to the booking
 *      form via DOM CustomEvents, then clears each stash — one-shot, no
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
        const doctor = window.sessionStorage.getItem("booking-preset-doctor");
        if (doctor) {
          window.sessionStorage.removeItem("booking-preset-doctor");
          window.dispatchEvent(
            new CustomEvent("booking:preset-doctor", { detail: doctor })
          );
        }
        const service = window.sessionStorage.getItem("booking-preset-service");
        if (service) {
          window.sessionStorage.removeItem("booking-preset-service");
          window.dispatchEvent(
            new CustomEvent("booking:preset-service", { detail: service })
          );
        }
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
