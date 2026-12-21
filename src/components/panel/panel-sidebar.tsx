"use client";

import {
  CalendarDays,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  MessageSquare,
  Settings,
  Undo2,
  UserRound,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Logo } from "@/components/shared/logo";
import { cn } from "@/lib/utils";
import { usePanelStore, type PanelView } from "@/lib/panel-store";
import type { PanelOverview } from "@/lib/panel-types";
import { panelCode, panelPhone } from "@/lib/utils/panel-format";

const navItems: { view: PanelView; icon: LucideIcon }[] = [
  { view: "dashboard", icon: LayoutDashboard },
  { view: "appointments", icon: CalendarDays },
  { view: "treatment", icon: ListChecks },
  { view: "invoices", icon: Wallet },
  { view: "messages", icon: MessageSquare },
  { view: "profile", icon: UserRound },
  { view: "settings", icon: Settings },
  { view: "support", icon: LifeBuoy },
];

export function PanelSidebarContent({
  data,
  activeView,
  onSelect,
  onBackToSite,
}: {
  data?: PanelOverview;
  activeView: PanelView;
  onSelect: (view: PanelView) => void;
  onBackToSite: () => void;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  /* Fix 9 — close the overlay panel before navigating home, so logout from
     the homepage overlay actually lands on the public home. */
  const closePanel = usePanelStore((s) => s.closePanel);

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

  const unread = data?.messages.filter((m) => !m.isRead).length ?? 0;
  const initial = data ? data.profile.fullName.trim()[0] : "ب";

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-6">
        <Logo />
        <p className="mt-2 text-[11px] text-muted-foreground">{t("tag")}</p>
      </div>

      {/* User card */}
      <div className="mx-3 mt-3 flex items-center gap-3 rounded-card border border-border/60 bg-accent/40 p-3.5">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-gold to-gold-soft text-lg font-black text-primary-dark ring-2 ring-gold/40"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          {data ? (
            <>
              <p className="truncate text-sm font-bold">
                {data.profile.fullName}
              </p>
              <p dir="ltr" className="truncate text-xs text-muted-foreground">
                {panelPhone(data.profile.phone, locale)}
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-20" />
            </>
          )}
        </div>
        <Badge
          variant="outline"
          className="shrink-0 border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] text-gold"
        >
          {t("patientArea")}
        </Badge>
      </div>

      {/* Navigation */}
      <nav
        aria-label={t("account")}
        className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]"
      >
        {navItems.map(({ view, icon: Icon }) => {
          const active = view === activeView;
          return (
            <button
              key={view}
              type="button"
              data-mgb=""
              onClick={() => onSelect(view)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex w-full items-center gap-3 rounded-input px-3.5 py-2.5 text-sm transition-[background-color,color] duration-200 ease-smooth",
                active
                  ? "bg-gold/10 font-bold text-gold shadow-gold ring-1 ring-gold/30"
                  : "font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-2 start-0 w-1 rounded-full bg-gold"
                />
              )}
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              <span className="truncate">{t(`nav.${view}`)}</span>
              {view === "messages" && unread > 0 && (
                <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-black text-primary-dark">
                  {panelCode(String(unread), locale)}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="space-y-2 border-t border-border/60 px-4 py-4">
        {/* Owner §5 — «خروج از حساب» is a destructive action: red text + red
            icon in the patient side menu (mobile sheet already uses the
            glisse destructive red button). Logout behaviour unchanged. */}
        <Button
          variant="ghost"
          className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          aria-label={t("logout")}
        >
          <LogOut className="me-2 size-4" aria-hidden="true" />
          {t("logout")}
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground hover:text-gold"
          onClick={onBackToSite}
        >
          <Undo2 className="me-2 size-4" aria-hidden="true" />
          {t("backToSite")}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          {t("version", { v: panelCode("1.4.0", locale) })}
        </p>
      </div>
    </div>
  );
}
