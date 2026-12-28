"use client";

import { useState } from "react";
import {
  Database,
  ExternalLink,
  Images,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useLogout } from "@/lib/panel-api";

type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number };

/**
 * Owner round §17 — unread contact-message badge on the admin nav. The
 * count comes from the (admin) layout (server-side, ContactMessage store) so
 * the shell stays a client component while the number is always fresh per
 * navigation. Zero renders nothing (no empty chrome).
 */
function NavBadge({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  return (
    <span
      className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-[11px] font-black leading-5 text-gold-contrast"
      aria-label={String(count)}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * Orchard-style admin shell: fixed sidebar + sticky topbar + content area.
 * Green/gold branded, fully RTL-aware, responsive down to mobile.
 */
export function AdminShell({
  children,
  unreadMessages = 0,
}: {
  children: React.ReactNode;
  /** Owner round §17 — unread ContactMessage count for the nav badge. */
  unreadMessages?: number;
}) {
  const t = useTranslations("admin");
  const tf = useTranslations("footer");
  /* Owner round §8 — the admin shell previously had NO sign-out at all:
     shared hook (server revoke + client cache clear + home redirect). */
  const tp = useTranslations("panel");
  const { logout, loggingOut } = useLogout();
  const pathname = usePathname();
  const locale = useLocale();
  const dir = getDirection(locale);
  const [menuOpen, setMenuOpen] = useState(false);

  const mainNav: NavItem[] = [
    { href: "/admin", label: t("nav.dashboard"), icon: LayoutDashboard },
  ];
  const contentNav: NavItem[] = [
    { href: "/admin/services", label: t("nav.services"), icon: Sparkles },
    { href: "/admin/doctors", label: t("nav.doctors"), icon: Stethoscope },
    { href: "/admin/news", label: t("nav.news"), icon: Newspaper },
    { href: "/admin/gallery", label: t("nav.gallery"), icon: Images },
  ];
  const inboxNav: NavItem[] = [
    {
      href: "/admin/messages",
      label: t("nav.messages"),
      icon: Inbox,
      // Owner round §17 — the inbox row carries the unread badge.
      badge: unreadMessages,
    },
    // Owner round §13 — the messaging center (ارسال پیام: ایمیل | پیامک |
    // اعلان) sits next to the inbox.
    { href: "/admin/messaging", label: t("nav.messaging"), icon: Send },
  ];

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  function renderNav(items: NavItem[]) {
    return items.map((item) => {
      const active = isActive(item.href);
      const Icon = item.icon;
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-input px-3 py-2.5 text-sm font-medium transition-colors duration-300 ease-smooth",
            active
              ? "bg-sidebar-accent text-gold ring-1 ring-gold/30"
              : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
          )}
        >
          <Icon
            className={cn(
              "size-4 shrink-0",
              active ? "text-gold" : "text-muted-foreground"
            )}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
          {item.badge ? <NavBadge count={item.badge} /> : null}
        </Link>
      );
    });
  }

  const sidebarNav = (
    <nav
      aria-label="Admin navigation"
      className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-4"
    >
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
          {t("nav.sectionMain")}
        </p>
        {renderNav(mainNav)}
      </div>
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
          {t("nav.sectionContent")}
        </p>
        {renderNav(contentNav)}
      </div>
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
          {t("nav.sectionInbox")}
        </p>
        {renderNav(inboxNav)}
      </div>
    </nav>
  );

  const sidebarFooter = (
    <div className="border-t border-sidebar-border p-4">
      <Button asChild variant="outline" className="w-full font-bold">
        <Link href="/">
          <ExternalLink className="me-2 size-4" aria-hidden="true" />
          {t("viewSite")}
        </Link>
      </Button>
      <Button
        variant="ghost"
        className="mt-1 w-full justify-start font-bold text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => void logout()}
        disabled={loggingOut}
        aria-label={tp("logout")}
      >
        <LogOut className="me-2 size-4" aria-hidden="true" />
        {tp("logout")}
      </Button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
        <Database className="size-3 text-gold" aria-hidden="true" />
        {t("orchardBadge")}
      </p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 flex-col border-e border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border px-5">
          <Link href="/" aria-label="Banafsheh">
            <Logo />
          </Link>
        </div>
        {sidebarNav}
        {sidebarFooter}
      </aside>

      {/* Topbar */}
      <div className="glass-sticky-bar sticky top-0 z-30 lg:ps-64">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2">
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
                // Mirrors the desktop sidebar position: RTL sidebar sits on
                // the right (start-0), LTR on the left.
                side={dir === "rtl" ? "right" : "left"}
                className="w-72"
              >
                <SheetHeader>
                  <SheetTitle>
                    <Logo />
                  </SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Admin navigation (mobile)"
                  className="flex flex-col gap-1 px-4"
                >
                  {renderNav([...mainNav, ...contentNav, ...inboxNav])}
                  <Button
                    asChild
                    variant="outline"
                    className="mt-4 w-full font-bold"
                  >
                    <Link href="/">
                      <ExternalLink className="me-2 size-4" aria-hidden="true" />
                      {t("viewSite")}
                    </Link>
                  </Button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                    <Database className="size-3 text-gold" aria-hidden="true" />
                    {t("orchardBadge")}
                  </p>
                </nav>
              </SheetContent>
            </Sheet>
            <div className="lg:hidden">
              <Link href="/" aria-label="Banafsheh">
                <Logo />
              </Link>
            </div>
            <Badge
              variant="outline"
              className="hidden gap-1.5 border-gold/40 bg-gold/10 px-3 py-1 text-gold lg:inline-flex"
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {t("area")}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Admin topbar: switcher at the inline-END (view-site beyond
                it, viewport edge on mobile) — align="end" grows the glass
                card toward the middle of the screen. */}
            <LocaleSwitcher align="end" />
            {/* Owner round §2 — SAME chip geometry as the locale switcher
                and the public header (glisse glass Button: 40px, full-circle,
                rim/blur/hover from .lg-glass) — no admin-only fork. */}
            <ThemeToggle chip />
            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden font-bold md:inline-flex"
            >
              <Link href="/">
                <ExternalLink className="me-2 size-4" aria-hidden="true" />
                {t("viewSite")}
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 lg:ps-64">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </div>
      </main>

      <footer className="mt-auto border-t border-border/60 py-5 text-center text-xs text-muted-foreground lg:ps-64">
        {tf("rights")}
      </footer>
    </div>
  );
}
