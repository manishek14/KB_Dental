"use client";

import { CalendarPlus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

/**
 * Hotfix §8 — the doctor-detail «رزرو نوبت» CTA. Keeps the visual server
 * markup (gold pill, icon, label) but goes through a client island so the
 * click can stash the doctor preset (Orchard doctorUserId) in sessionStorage
 * BEFORE the home navigation starts. The home page's
 * AppointmentAnchorController then scrolls to `#appointment` AND relays the
 * preset to the booking form (which pre-selects the doctor when the id is
 * bookable). If sessionStorage is unavailable the navigation still lands on
 * the booking section — the required behavior never depends on the preset.
 */
export function DoctorBookCta({
  doctorUserId,
  label,
}: {
  doctorUserId: string | null;
  label: string;
}) {
  return (
    <Button
      asChild
      className="w-fit bg-gold font-black text-gold-contrast shadow-gold hover:brightness-105"
    >
      <Link
        href="/#appointment"
        onClick={() => {
          if (!doctorUserId) return;
          try {
            window.sessionStorage.setItem("booking-preset-doctor", doctorUserId);
          } catch {
            // privacy mode — scroll-only fallback is fine
          }
        }}
      >
        <CalendarPlus className="me-2 size-4" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}
