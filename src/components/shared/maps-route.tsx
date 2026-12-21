import { MapPin } from "lucide-react";
import { clinicContact } from "@/lib/utils/constants";

/**
 * Iranian navigation deep links (owner §4) — Google Maps is NEVER the
 * default. Primary: Neshan (نشان); secondary: Balad (بلد). Both open the
 * clinic's place query from the shared contact constants (single source of
 * truth). Pure links — server-component safe, glass hooks (data-mgb) keep
 * them inside the shared mobile Glass contract.
 */
const neshanUrl = `https://neshan.org/maps/search/${encodeURIComponent(
  clinicContact.mapsQuery
)}`;
const baladUrl = `https://balad.ir/search?q=${encodeURIComponent(
  clinicContact.mapsQuery
)}`;

export function MapsRouteLinks({
  primaryLabel,
  secondaryLabel,
}: {
  primaryLabel: string;
  secondaryLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={neshanUrl}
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
        href={baladUrl}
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
