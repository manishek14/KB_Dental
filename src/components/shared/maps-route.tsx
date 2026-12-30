import { MapPin } from "lucide-react";
import { getLocale } from "next-intl/server";
import { clinicContact } from "@/lib/utils/constants";

/**
 * Navigation deep links (owner §4, updated 2026-12-30) — locale-aware:
 *   fa  → primary: the owner's EXACT Neshan short link; secondary: Balad.
 *   en | ar | de → primary: GOOGLE Maps directions at the exact clinic
 *         coordinates (stable `?api=1&destination=` format); secondary:
 *         Neshan (Iranian users opening the non-fa pages still get an
 *         Iranian map one click away).
 *
 * COORDINATE URLs (owner round §4/§5): every link opens the clinic's EXACT
 * point from the shared contact constants (single source of truth — the same
 * lat/lng the /api/map/static pin renders from), so the click target can
 * never disagree with the rendered map. Pure links — server-component safe,
 * glass hooks (data-mgb) keep them inside the shared mobile Glass contract.
 */
export async function MapsRouteLinks({
  primaryLabel,
  secondaryLabel,
}: {
  primaryLabel: string;
  secondaryLabel: string;
}) {
  const locale = await getLocale();
  const primaryUrl =
    locale === "fa" ? clinicContact.neshanMapsUrl : clinicContact.googleMapsUrl;
  const secondaryUrl =
    locale === "fa" ? clinicContact.baladMapsUrl : clinicContact.neshanMapsUrl;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={primaryUrl}
        target="_blank"
        rel="noreferrer"
        // Hooked into the shared mobile Glass system: anchor CTAs
        // are buttons too (Phase 20 §6 — no interactive control
        // may stay outside the glass contract).
        data-mgb=""
        data-variant="gold"
        className="relative inline-flex items-center gap-2 rounded-input bg-gold px-6 py-3 text-sm font-bold text-gold-contrast shadow-gold transition-[transform,background-color,box-shadow] duration-300 ease-smooth hover:-translate-y-0.5 hover:bg-gold-soft hover:shadow-gold-lg"
      >
        <MapPin className="size-4" aria-hidden="true" />
        {primaryLabel}
      </a>
      <a
        href={secondaryUrl}
        target="_blank"
        rel="noreferrer"
        data-mgb=""
        className="relative inline-flex items-center gap-2 rounded-input border border-border/70 bg-card/60 px-4 py-3 text-sm font-bold backdrop-blur-sm transition-[transform,background-color,box-shadow] duration-300 ease-smooth hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-gold"
      >
        {secondaryLabel}
      </a>
    </div>
  );
}
