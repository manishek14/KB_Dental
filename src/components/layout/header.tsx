"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Menu, Phone, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePanelStore } from "@/lib/panel-store";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { clinicContact } from "@/lib/utils/constants";
import { Logo } from "@/components/shared/logo";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";

const navItems = [
  { href: "/", label: "home" },
  { href: "/services", label: "services" },
  { href: "/about", label: "about" },
  { href: "/doctors", label: "doctors" },
  { href: "/gallery", label: "gallery" },
  { href: "/news", label: "news" },
  { href: "/contact", label: "contact" },
] as const;

export function Header() {
  const t = useTranslations("nav");
  const tc = useTranslations("contact");
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const openPanel = usePanelStore((s) => s.openPanel);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const overlay = !scrolled;
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 w-full pt-[env(safe-area-inset-top,0px)] transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300 ease-smooth",
        scrolled ? "glass-sticky-bar" : "border-b border-transparent bg-transparent"
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 transition-[height] duration-300 ease-smooth sm:px-6",
          overlay ? "h-20" : "h-16"
        )}
      >
        <Link href="/" aria-label={t("home")} className={cn(overlay && "text-white")}>
          <Logo />
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-0.5 lg:flex"
        >
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // §5B: whitespace-nowrap prevents Persian label wrapping
                  // (درباره ما / نمونه کارها / تماس با ما) at intermediate
                  // desktop widths; padding narrows at lg and restores at xl
                  // so the 7-item nav + phone + controls stay balanced without
                  // shrinking font sizes or using fixed widths.
                  "group relative rounded-input px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-300 ease-smooth xl:px-3",
                  overlay
                    ? active
                      ? "text-gold"
                      : "text-white/85 hover:text-white"
                    : active
                      ? "text-gold"
                      : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(item.label)}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-3 bottom-1 h-0.5 origin-center rounded-full bg-gold transition-transform duration-300 ease-smooth",
                    active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          {/* Owner §7 — the locale trigger moves to the START side of the
              controls row (RTL: the physical right, the phone icon's old
              spot) and the glass menu now opens toward that same edge
              (align="end" → the card grows into the free gap between the
              controls and the brand, never over the phone or the logo).
              The ≤440px `.header-locale-anchor` width clamp (globals.css)
              keeps the card fully on-screen at ~386px. */}
          <div
            className={cn(
              "header-locale-anchor flex items-center",
              overlay &&
                "[&_button:not([role=menuitem])]:text-white [&_button:not([role=menuitem]):hover]:bg-white/15 [&_button:not([role=menuitem]):hover]:text-white"
            )}
          >
            <LocaleSwitcher align="end" />
          </div>
          {/* P2 mobile/tablet phone access: an icon-only 44px tel: button on
              widths below xl (the desktop text link below stays unchanged).
              Hiding the phone number completely is NOT an acceptable
              "responsive" solution — it must stay reachable and tappable on
              mobile without overflowing the header. */}
          <a
            href={`tel:${clinicContact.phoneE164}`}
            data-mgb-compact=""
            aria-label={tc("phoneValue")}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-input transition-colors duration-200 xl:hidden",
              overlay ? "text-white hover:bg-white/15 hover:text-gold" : "text-foreground hover:bg-accent hover:text-gold"
            )}
          >
            <Phone className="size-5 text-gold" aria-hidden="true" />
          </a>
          <a
            href={`tel:${clinicContact.phoneE164}`}
            // Text-link on desktop; hooked for consistency with the glass
            // contract (rules are mobile-scoped — desktop look unchanged).
            data-mgb-compact=""
            className={cn(
              "hidden items-center gap-2 rounded-input px-3 py-2 text-sm font-bold whitespace-nowrap tabular-nums transition-colors duration-200 xl:inline-flex",
              overlay ? "text-white hover:text-gold" : "text-foreground hover:text-gold"
            )}
          >
            <Phone className="size-4 text-gold" aria-hidden="true" />
            <span dir="ltr">{tc("phoneValue")}</span>
          </a>
          <div
            className={cn(
              // Theme toggle keeps a compact glass pill (the locale trigger
              // now lives outside it — owner §7) so the header still reads
              // as tidy control groups instead of scattered chrome.
              "flex items-center rounded-full border border-border/40 bg-background/40 p-0.5 backdrop-blur-sm",
              overlay &&
                "border-white/15 bg-white/10 [&_button:not([role=menuitem])]:text-white [&_button:not([role=menuitem]):hover]:bg-white/15 [&_button:not([role=menuitem]):hover]:text-white"
            )}
          >
            <ThemeToggle />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openPanel()}
            aria-label={t("panel")}
            className={cn(
              // §5A: the patient-panel action is the header's primary
              // identity CTA — refined GLASS pill (brand dark-green surface,
              // gold rim, soft shadow) instead of the plain white outline,
              // in BOTH the transparent-overlay and scrolled states. The
              // glass look maps the theme-scoped --glass-* tokens directly
              // as utilities (arbitrary values) so they win the cascade
              // over the outline variant's bg/border utilities.
              "hidden border border-[var(--glass-border)] bg-[var(--glass-bg)] font-bold backdrop-blur-md md:inline-flex",
              "shadow-[var(--glass-shadow)] transition-[background-color,border-color,box-shadow] duration-200 ease-smooth",
              "hover:border-gold/45 hover:bg-[var(--glass-bg-hover)] hover:shadow-gold active:scale-[0.97]",
            )}
          >
            <UserRound className="me-0 size-4 text-gold xl:me-2" aria-hidden="true" />
            {/* §5B: icon-only pill below xl (saves ~70px at 1024–1279 so
                the nav, phone and controls fit without wrapping); full label
                from xl up. aria-label keeps it accessible. */}
            <span className="hidden xl:inline">{t("panel")}</span>
          </Button>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={t("openMenu")}
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              // Owner §10 — the drawer opens from the physical LEFT edge of
              // the viewport in BOTH directions, with the matching
              // slide-in/out animation. Backdrop/blur scrim unchanged;
              // items keep their glass treatment.
              side="left"
              // Glass drawer: the shared mobile Glass system frosts the
              // sheet surface ([data-slot='sheet-content']) and the scrim
              // ([data-slot='sheet-overlay']); these classes only tune the
              // inner layout of THIS menu.
              className="w-72 pb-[max(env(safe-area-inset-bottom),16px)]"
            >
              <SheetHeader className="border-b border-border/50 px-5 pb-4">
                <SheetTitle>
                  <Logo />
                </SheetTitle>
              </SheetHeader>
              <nav
                aria-label="Mobile navigation"
                className="flex flex-col gap-1 px-4 pt-3"
              >
                {navItems.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                      // data-mgb hooks every menu item into the shared
                      // mobile Glass system (rim, blur, 44px target).
                      data-mgb=""
                      className={cn(
                        "rounded-input px-3 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-accent text-gold"
                          : "text-foreground hover:bg-accent hover:text-gold"
                      )}
                    >
                      {t(item.label)}
                    </Link>
                  );
                })}
                <Button
                  variant="outline"
                  className="mt-3 w-full font-bold"
                  onClick={() => {
                    setMenuOpen(false);
                    openPanel();
                  }}
                >
                  <UserRound className="me-2 size-4" aria-hidden="true" />
                  {t("panel")}
                </Button>
                <Button asChild variant="gold" className="mt-1 w-full">
                  <Link href="/#appointment" onClick={() => setMenuOpen(false)}>
                    <CalendarPlus className="me-2 size-4" aria-hidden="true" />
                    {t("book")}
                  </Link>
                </Button>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
        {/* Owner §8 — the header chrome no longer duplicates the hero
            booking CTA: the hero/slider «رزرو نوبت» remains the only
            persistent Book button. The hamburger drawer below keeps its
            Book nav action for one-tap access after opening the menu. */}
      </div>
    </header>
  );
}
