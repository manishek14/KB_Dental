"use client";

import { Link } from "@/i18n/navigation";

/**
 * Owner round §7 — the services-grid «رزرو این خدمت» CTA. Same pattern as the
 * doctor-detail DoctorBookCta (hotfix §8): the click stashes the service
 * preset (Orchard contentItemId — the SAME id the booking form's service
 * Select is keyed on) in sessionStorage BEFORE the `/#appointment`
 * navigation starts. The home page's AppointmentAnchorController then
 * smooth-scrolls to `#appointment` and relays the preset to the booking form
 * (which pre-selects the service the card was opened from). If sessionStorage
 * is unavailable the navigation still lands on the booking section — the
 * required behavior never depends on the preset.
 *
 * Server-rendered children (label + directional forward icon, glass classes)
 * are passed through untouched so the public page keeps its exact look.
 */
export function ServiceBookCta({
  serviceId,
  children,
  className,
}: {
  serviceId: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href="/#appointment"
      className={className}
      onClick={() => {
        try {
          window.sessionStorage.setItem("booking-preset-service", serviceId);
        } catch {
          // privacy mode — scroll-only fallback is fine
        }
      }}
    >
      {children}
    </Link>
  );
}
