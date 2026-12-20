"use client";

import { useState } from "react";
import { Bell, LogOut } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Menu as GlassMenu } from "glisse";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useRouter } from "@/i18n/navigation";
import { usePanelStore, type PanelView } from "@/lib/panel-store";
import { panelNumber } from "@/lib/utils/panel-format";

/**
 * Desktop (lg+) panel topbar.
 *
 * Fix 9 — header actions redesign: the bell shortcut is replaced by the
 * SAME utility pair as the public header (theme toggle + locale switcher)
 * plus a ⋮ menu holding notifications and logout, so mobile and desktop
 * chrome stay consistent. Logout closes the overlay panel (if any) and
 * navigates to the public home instead of no-oping on the same route.
 */
export function PanelTopbar({
  viewLabel,
  unread,
  userName,
  onNavigate,
}: {
  viewLabel: string;
  unread: number;
  userName?: string;
  onNavigate: (view: PanelView) => void;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const router = useRouter();
  const closePanel = usePanelStore((s) => s.closePanel);
  const [loggingOut, setLoggingOut] = useState(false);
  const initial = userName ? userName.trim()[0] : "ب";

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Revokes the Orchard refresh token and clears the auth cookies.
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setLoggingOut(false);
      closePanel();
      router.push("/");
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-20 hidden h-16 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl sm:px-6 lg:flex">
      <div className="flex min-w-0 items-center gap-1.5">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink
                aria-label={t("root")}
                className="cursor-pointer text-muted-foreground"
                onClick={() => onNavigate("dashboard")}
              >
                {t("root")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="font-bold text-gold">
                {viewLabel}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <ThemeToggle />
        {/* Desktop topbar: switcher near the inline-END edge — grow the
            glass card toward the middle, never off the viewport edge. */}
        <LocaleSwitcher align="end" />
        <GlassMenu
          aria-label={t("openMenu")}
          items={[
            {
              label: t("notifications"),
              icon: <Bell />,
              onSelect: () => onNavigate("messages"),
            },
            "separator",
            {
              label: t("logout"),
              icon: <LogOut />,
              destructive: true,
              disabled: loggingOut,
              onSelect: () => void handleLogout(),
            },
          ]}
        />
        <button
          type="button"
          data-mgb=""
          onClick={() => onNavigate("profile")}
          className="flex items-center gap-2.5 rounded-full border border-border/60 bg-card/60 py-1.5 pe-4 ps-1.5 transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-gold/50 hover:shadow-gold"
          aria-label={t("account")}
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-linear-to-br from-gold to-gold-soft text-sm font-black text-primary-dark ring-1 ring-gold/40"
          >
            {initial}
          </span>
          <span className="hidden text-sm font-bold sm:block">{userName}</span>
          {unread > 0 && (
            <span className="flex size-4 items-center justify-center rounded-full bg-gold text-[10px] font-black text-primary-dark">
              {panelNumber(unread, locale)}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
