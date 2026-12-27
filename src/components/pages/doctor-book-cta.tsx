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
 *
 * Owner round §16 — the button now uses the BUTTON GOLD VARIANT instead of
 * the default variant + lookalike classes: the default variant carries its
 * own hover:bg-primary/90 (DARK green), which beat the gold classes on hover
 * and left dark text on a dark pill («رزرو نوبت» went fully dark on hover —
 * the owner's screenshot). The gold variant hovers gold -> soft gold with
 * the dark contrast text kept, readable in light and dark themes alike.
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
      variant="gold"
      className="w-fit font-black"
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
