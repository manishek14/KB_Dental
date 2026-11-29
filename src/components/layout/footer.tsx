import { Clock, Instagram, Mail, MapPin, Phone, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/shared/logo";

const quickLinks = [
  { href: "/", label: "home" },
  { href: "/#services", label: "services" },
  { href: "/#appointment", label: "book" },
] as const;

export function Footer() {
  const t = useTranslations("footer");
  const tc = useTranslations("contact");
  const tn = useTranslations("nav");

  return (
    <footer className="mt-auto border-t border-border/60 bg-card/40">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="flex flex-col gap-4">
            <Logo />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("aboutText")}
            </p>
            <div className="flex items-center gap-2">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="flex size-9 items-center justify-center rounded-input border border-border text-muted-foreground transition-colors duration-200 ease-smooth hover:border-gold/40 hover:text-gold"
              >
                <Instagram className="size-4" aria-hidden="true" />
              </a>
              <a
                href="https://telegram.org"
                target="_blank"
                rel="noreferrer"
                aria-label="Telegram"
                className="flex size-9 items-center justify-center rounded-input border border-border text-muted-foreground transition-colors duration-200 ease-smooth hover:border-gold/40 hover:text-gold"
              >
                <Send className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h3 className="mb-4 text-sm font-bold">{t("quickLinks")}</h3>
            <ul className="flex flex-col gap-2.5 text-sm">
              {quickLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-muted-foreground transition-colors hover:text-gold"
                  >
                    {tn(item.label)}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/dashboard"
                  className="text-muted-foreground transition-colors hover:text-gold"
                >
                  {t("patientPanel")}
                </Link>
              </li>
              <li>
                <Link
                  href="/admin"
                  className="text-muted-foreground transition-colors hover:text-gold"
                >
                  {t("adminPanel")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="mb-4 text-sm font-bold">{t("contactTitle")}</h3>
            <ul className="flex flex-col gap-3 text-sm text-muted-foreground">
              <li className="flex items-center gap-2.5">
                <Phone className="size-4 shrink-0 text-gold" aria-hidden="true" />
                <span dir="ltr">{tc("phoneValue")}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="size-4 shrink-0 text-gold" aria-hidden="true" />
                <span dir="ltr">info@banafshehdentalclinic.ir</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                <span>{tc("addressValue")}</span>
              </li>
            </ul>
          </div>

          {/* Working hours */}
          <div>
            <h3 className="mb-4 text-sm font-bold">{t("hoursTitle")}</h3>
            <div className="flex items-start gap-2.5 text-sm text-muted-foreground">
              <Clock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
              <span>{t("hoursValue")}</span>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-border/40 pt-6 text-center text-sm text-muted-foreground">
          {t("rights")}
        </div>
      </div>
    </footer>
  );
}
