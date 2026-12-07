"use client";

import { useState } from "react";
import {
  Bell,
  CalendarDays,
  CalendarPlus,
  LayoutDashboard,
  LayoutGrid,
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
import { useLocale, useTranslations } from "next-intl";
import {
  Button as GlassButton,
  Menu as GlassMenu,
  Sheet as GlassSheet,
  TabBar as GlassTabBar,
  Toolbar as GlassToolbar,
  ToolbarTitle,
} from "glisse";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { panelCode } from "@/lib/utils/panel-format";
import type { PanelView } from "@/lib/panel-store";

/**
 * Glisse Liquid-Glass chrome for the patient panel on mobile (< lg).
 * - Toolbar: sticky glass header (back, title, bell, quick-action menu)
 * - TabBar:  fixed glass bottom navigation with a "more" entry
 * - Sheet:   glass bottom sheet holding the full navigation + account actions
 *
 * Desktop (lg+) keeps the sidebar + topbar and never renders this layer.
 */

const PRIMARY_TABS: { view: PanelView; icon: LucideIcon }[] = [
  { view: "dashboard", icon: LayoutDashboard },
  { view: "appointments", icon: CalendarDays },
  { view: "messages", icon: MessageSquare },
  { view: "profile", icon: UserRound },
];

const ALL_ITEMS: { view: PanelView; icon: LucideIcon }[] = [
  { view: "dashboard", icon: LayoutDashboard },
  { view: "appointments", icon: CalendarDays },
  { view: "treatment", icon: ListChecks },
  { view: "invoices", icon: Wallet },
  { view: "messages", icon: MessageSquare },
  { view: "profile", icon: UserRound },
  { view: "settings", icon: Settings },
  { view: "support", icon: LifeBuoy },
];

export function MobileGlassChrome({
  viewLabel,
  userName,
  unread,
  activeView,
  onSelect,
  onBackToSite,
  onBook,
}: {
  viewLabel: string;
  userName?: string;
  unread: number;
  activeView: PanelView;
  onSelect: (view: PanelView) => void;
  onBackToSite: () => void;
  onBook: () => void;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Revokes the Orchard refresh token and clears the auth cookies.
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setLoggingOut(false);
      router.push("/");
      router.refresh();
    }
  }

  const handleSelect = (view: PanelView) => {
    setMoreOpen(false);
    onSelect(view);
  };

  const messagesLabel = t("nav.messages");

  return (
    <div className="lg:hidden">
      {/* Glass toolbar — fixed header (out of flex flow so it never
          squeezes the content column; glass frosts what scrolls beneath). */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 pt-[max(env(safe-area-inset-top),8px)]">
        <div className="pointer-events-auto px-3 pb-2 pt-2">
          <GlassToolbar
            aria-label={t("patientArea")}
            className="w-full"
            items={[
              [
                {
                  label: t("backToSite"),
                  icon: <Undo2 />,
                  onSelect: onBackToSite,
                },
              ],
              <ToolbarTitle
                key="title"
                title={viewLabel}
                subtitle={userName}
              />,
              "spacer",
              [
                {
                  label: t("notifications"),
                  icon: <Bell />,
                  onSelect: () => handleSelect("messages"),
                },
              ],
              <GlassMenu
                key="menu"
                aria-label={t("openMenu")}
                items={[
                  {
                    label: t("appointments.new"),
                    icon: <CalendarPlus />,
                    onSelect: onBook,
                  },
                  "separator",
                  {
                    label: t("logout"),
                    icon: <LogOut />,
                    destructive: true,
                    onSelect: () => void handleLogout(),
                  },
                ]}
              />,
            ]}
          />
        </div>
      </div>

      {/* Glass bottom tab bar with safe-area padding. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
        <GlassTabBar
          aria-label={t("account")}
          className="pointer-events-auto"
          items={[
            ...PRIMARY_TABS.map(({ view, icon: Icon }) => ({
              value: view,
              label:
                view === "messages" && unread > 0 ? (
                  <span className="relative">
                    {messagesLabel}
                    <span
                      aria-hidden="true"
                      className="absolute -end-1.5 -top-1 size-2 rounded-full bg-gold"
                    />
                  </span>
                ) : (
                  t(`nav.${view}`)
                ),
              icon: <Icon />,
            })),
            { value: "more", label: t("nav.more"), icon: <LayoutGrid /> },
          ]}
          value={activeView}
          onValueChange={(value) =>
            value === "more" ? setMoreOpen(true) : onSelect(value as PanelView)
          }
        />
      </div>

      {/* Glass bottom sheet — full navigation + account actions. */}
      <GlassSheet
        aria-label={t("patientArea")}
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title={t("patientArea")}
        closeButton
        fullWidth
      >
        <nav
          aria-label={t("account")}
          className="flex flex-col gap-1 px-4 pt-2"
        >
          {ALL_ITEMS.map(({ view, icon: Icon }) => {
            const active = view === activeView;
            return (
              <button
                key={view}
                type="button"
                data-mgb=""
                onClick={() => handleSelect(view)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-input px-3.5 py-3 text-sm transition-colors duration-200",
                  active
                    ? "bg-gold/10 font-bold text-gold"
                    : "font-medium text-foreground hover:bg-accent"
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">{t(`nav.${view}`)}</span>
                {view === "messages" && unread > 0 && (
                  <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-black text-primary-dark">
                    {panelCode(String(unread), locale)}
                  </span>
                )}
                {active && !(view === "messages" && unread > 0) && (
                  <span
                    aria-hidden="true"
                    className="ms-auto size-2 rounded-full bg-gold"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-3 flex items-center gap-2 px-4 pb-[max(env(safe-area-inset-bottom),20px)]">
          <GlassButton
            className="flex-1"
            icon={<Undo2 />}
            onClick={onBackToSite}
          >
            {t("backToSite")}
          </GlassButton>
          <GlassButton
            destructive
            loading={loggingOut}
            icon={<LogOut />}
            onClick={() => void handleLogout()}
            aria-label={t("logout")}
          >
            {t("logout")}
          </GlassButton>
        </div>
      </GlassSheet>
    </div>
  );
}
