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
  Toolbar as GlassToolbar,
  ToolbarTitle,
} from "glisse";
import { SegmentedControl } from "@/components/ui/segmented-control";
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
  /* Views outside the primary four (settings, support, ...) select no tab:
     the thumb disappears instead of lying about "dashboard" being active. */
  const primaryValue = PRIMARY_TABS.some((tab) => tab.view === activeView)
    ? activeView
    : ("__none__" as PanelView);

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
              /* Fix 4 — the menu trigger sits BEFORE the bell in DOM order.
                 In RTL the glisse menu card grows from the trigger toward
                 the toolbar's start side; with the menu last (old order) it
                 grew over the bell. Menu first -> the card opens away from
                 the bell in both directions, and the order is identical on
                 every panel page (single chrome component). */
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
              [
                {
                  label: t("notifications"),
                  icon: <Bell />,
                  onSelect: () => handleSelect("messages"),
                },
              ],
            ]}
          />
        </div>
      </div>

      {/* Glass bottom tab bar with safe-area padding. Fix 2 — project iOS
          SegmentedControl (tablist/tab + aria-selected) instead of the glisse
          TabBar: glisse springs its thumb left-to-right by index with no RTL
          handling, so on this RTL site the selection landed under the wrong
          tab. The layoutId thumb measures the real box -> RTL-safe. The four
          primary views are real tabs; "more" is a separate trigger (never a
          selected state) beside them inside the same glass capsule. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-full border border-border/60 bg-card/80 p-1 shadow-lg backdrop-blur-xl"
          style={{ maxWidth: "min(100%, 26rem)" }}
        >
          <SegmentedControl
            ariaLabel={t("account")}
            variant="tabs"
            layoutId="panel-bottom-tabs"
            size="sm"
            className="min-w-0 flex-1"
            options={PRIMARY_TABS.map(({ view, icon: Icon }) => ({
              value: view,
              label:
                view === "messages" && unread > 0 ? (
                  <span className="relative inline-flex items-center">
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
            }))}
            value={primaryValue}
            onValueChange={(value) => onSelect(value as PanelView)}
          />
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label={t("nav.more")}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-200 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <LayoutGrid className="size-5" aria-hidden="true" />
          </button>
        </div>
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
