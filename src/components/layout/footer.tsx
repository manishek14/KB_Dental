import { Clock, Instagram, Mail, MapPin, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/shared/logo";
import { NewsletterForm } from "@/components/home/newsletter-form";
import { clinicContact, serviceOptions } from "@/lib/utils/constants";

const quickLinks = [
  { href: "/", label: "home" },
  { href: "/services", label: "services" },
  { href: "/about", label: "about" },
  { href: "/doctors", label: "doctors" },
  { href: "/gallery", label: "gallery" },
  { href: "/news", label: "news" },
  { href: "/contact", label: "contact" },
  { href: "/#appointment", label: "book" },
] as const;

export function Footer() {
  const t = useTranslations("footer");
  const tc = useTranslations("contact");
  const tn = useTranslations("nav");
  const ts = useTranslations("services");

  return (
    <footer className="on-dark-surface relative mt-auto overflow-hidden bg-primary-dark text-foreground">
      <div
        aria-hidden="true"
        className="divider-gold absolute inset-x-0 top-0"
      />
      <div
        aria-hidden="true"
        className="pattern-dots pointer-events-none absolute inset-0 opacity-30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 end-1/4 size-80 rounded-full bg-gold/5 blur-3xl"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-14 sm:px-6">
        {/* Newsletter strip */}
        <div className="mb-12 flex flex-col items-start justify-between gap-5 rounded-card border border-gold/25 bg-primary/60 p-6 backdrop-blur-sm sm:flex-row sm:items-center sm:p-7">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-lg font-extrabold text-gold">
              {t("newsletterTitle")}
            </h3>
            <p className="text-sm text-muted-foreground">{t("newsletterText")}</p>
          </div>
          <NewsletterForm />
        </div>

        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="flex flex-col gap-4">
            {/* Owner round 7 §2 — the footer is an always-dark surface
                (bg-primary-dark + on-dark-surface) in BOTH themes, so the
                brand renders in the light tone: inverted mark + white
                wordmark, matching the token-scoped light text around it.
                New round §5 — optical column alignment: the two-line logo
                block is lifted so its wordmark row sits level with the
                sibling h3 titles' row (measured logo block center 145 vs
                h3 center 135 at 1253px; -mt-2.5 evens them). */}
            <Logo tone="light" className="-mt-2.5" />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("aboutText")}
            </p>
          </div>

          {/* Quick links */}
          <div>
            <h3 className="mb-4 text-sm font-bold tracking-wide text-gold">
              {t("quickLinks")}
            </h3>
            <ul className="flex flex-col gap-2.5 text-sm">
              {quickLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center text-muted-foreground transition-[color,padding] duration-200 ease-smooth hover:ps-1 hover:text-gold"
                  >
                    {tn(item.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div>
            <h3 className="mb-4 text-sm font-bold tracking-wide text-gold">
              {t("servicesTitle")}
            </h3>
            <ul className="flex flex-col gap-2.5 text-sm">
              {serviceOptions.map((service) => (
                <li key={service}>
                  <Link
                    href="/services"
                    className="inline-flex items-center text-muted-foreground transition-[color,padding] duration-200 ease-smooth hover:ps-1 hover:text-gold"
                  >
                    {ts(`${service}.name`)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="mb-4 text-sm font-bold tracking-wide text-gold">
              {t("contactTitle")}
            </h3>
            <ul className="flex flex-col gap-3 text-sm text-muted-foreground">
              <li className="flex items-center gap-2.5">
                <Phone className="size-4 shrink-0 text-gold" aria-hidden="true" />
                <span dir="ltr">{tc("phoneValue")}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="size-4 shrink-0 text-gold" aria-hidden="true" />
                <a
                  href={`mailto:${clinicContact.email}`}
                  className="transition-colors duration-200 hover:text-gold"
                  dir="ltr"
                >
                  {tc("emailValue")}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-gold"
                  aria-hidden="true"
                />
                <span>{tc("addressValue")}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock
                  className="mt-0.5 size-4 shrink-0 text-gold"
                  aria-hidden="true"
                />
                <span>{t("hoursValue")}</span>
              </li>
              {/* Owner round §14 — official clinic Instagram, visible on the
                  footer contact column with the same gold-hover chip treatment
                  the contact page socials use. */}
              <li className="flex items-center gap-2.5">
                <Instagram
                  className="size-4 shrink-0 text-gold"
                  aria-hidden="true"
                />
                <a
                  href={clinicContact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors duration-200 hover:text-gold"
                  dir="ltr"
                >
                  banafshehdentalclinic
                </a>
              </li>
            </ul>

            {/* Owner round 7 §13 — Neshan location map for fa (NOT Google);
                non-fa locales deep-link Google Maps (§4) while the in-page
                preview image stays the Neshan static render (same pin for
                every locale). The image is served by the server-only proxy
                /api/map/static (NESHAN_API_KEY stays server-side in sms.env;
                the browser sees only lat/lng/zoom/size). The proxy itself
                degrades to a styled glass pin placeholder when the static
                API rejects, so this card can never render broken. Clicking
                the card — and the «مسیریابی» chip — opens the locale's map
                provider at the clinic's EXACT coordinates. */}
            <FooterMapCard
              mapRouteLabel={t("mapRoute")}
              mapAlt={t("mapAlt")}
              lat={clinicContact.lat}
              lng={clinicContact.lng}
            />
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center gap-3">
          <span
            aria-hidden="true"
            className="h-px w-full max-w-md bg-linear-to-r from-transparent via-gold/50 to-transparent"
          />
          <p className="text-center text-sm text-muted-foreground">
            {t("rights")}
          </p>
        </div>
      </div>
    </footer>
  );
}

/**
 * Owner round (2026-12-30 §4) — the maps deep link follows the locale:
 * fa keeps the owner's EXACT Neshan short link, every other locale opens
 * GOOGLE Maps at the exact clinic coordinates (stable `?api=1&destination=`
 * directions URL). The in-page preview image stays the Neshan static render
 * (same pin for every locale; NESHAN_API_KEY stays server-side in the
 * /api/map/static proxy, which degrades to a styled glass pin placeholder
 * when the static API rejects — this card can never render broken).
 * Async server child so the sync parent keeps using useTranslations.
 */
async function FooterMapCard({
  mapRouteLabel,
  mapAlt,
  lat,
  lng,
}: {
  mapRouteLabel: string;
  mapAlt: string;
  lat: number;
  lng: number;
}) {
  const locale = await getLocale();
  const mapsUrl =
    locale === "fa"
      ? clinicContact.neshanMapsUrl
      : clinicContact.googleMapsUrl;

  return (
    <a
      href={mapsUrl}
      target="_blank"
      rel="noreferrer"
      aria-label={mapRouteLabel}
      className="group mt-4 block overflow-hidden rounded-card border border-gold/25 bg-primary/40 shadow-[var(--glass-shadow)] transition-[border-color,box-shadow] duration-300 hover:border-gold/50 hover:shadow-gold"
    >
      <img
        src={`/api/map/static?lat=${lat}&lng=${lng}&zoom=15&width=560&height=280`}
        alt={mapAlt}
        width={560}
        height={280}
        loading="lazy"
        className="h-40 w-full object-cover transition-transform duration-500 ease-smooth group-hover:scale-[1.03]"
      />
      <span className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-gold">
        <MapPin className="size-4" aria-hidden="true" />
        {mapRouteLabel}
      </span>
    </a>
  );
}
