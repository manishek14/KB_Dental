"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  History,
  ListChecks,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  PhoneCall,
  Stethoscope,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { clinicContact } from "@/lib/utils/constants";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AppointmentsTable } from "@/components/panel/appointments-table";
import { usePanelAction } from "@/lib/panel-api";
import {
  PanelEmpty,
  PanelPageHeader,
  PanelStatCard,
  StatusBadge,
  appointmentStatusTone,
  filterAppointments,
  isUpcomingAppointment,
} from "@/components/panel/panel-ui";
import type { PanelOverview } from "@/lib/panel-types";
import type { PanelView } from "@/lib/panel-store";
import { getDirection } from "@/i18n/routing";
import {
  panelCountdown,
  panelCurrency,
  panelDate,
  panelDateTime,
  panelDay,
  panelMonth,
  panelNumber,
  panelTime,
  panelTimeAgo,
  panelWeekday,
  panelYear,
} from "@/lib/utils/panel-format";

// Fix 3 — recent-appointments filter values (same shape as the
// appointments view filter).
const RECENT_FILTERS = ["all", "upcoming", "past"] as const;
type RecentFilter = (typeof RECENT_FILTERS)[number];

export function DashboardView({
  data,
  onNavigate,
  onBook,
  onBackToSite,
}: {
  data: PanelOverview;
  onNavigate: (view: PanelView) => void;
  onBook: () => void;
  onBackToSite: () => void;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const BackIcon = getDirection(locale) === "rtl" ? ArrowRight : ArrowLeft;
  // REAL reschedule flow (P1): the "change" button cancels the upcoming
  // appointment through the backend (Orchard policy + refund rules apply)
  // and then opens the booking form for the replacement slot. No fake toast.
  const action = usePanelAction();
  const [confirmingChange, setConfirmingChange] = useState(false);

  // Fix 3 (dashboard mirror of the appointments view) — the recent list's
  // filter is a single source of truth. The table applies it only after the
  // segmented thumb settles (`applied` mirror with a 350ms fallback for
  // reduced-motion/headless), so selection animates first (iOS feel).
  const [recentFilter, setRecentFilter] = useState<RecentFilter>("all");
  const [appliedFilter, setAppliedFilter] = useState<RecentFilter>("all");
  const settleTimer = useRef<number | null>(null);

  useEffect(() => {
    if (recentFilter === appliedFilter) return;
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(
      () => setAppliedFilter(recentFilter),
      350
    );
    return () => {
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
    };
  }, [recentFilter, appliedFilter]);

  const RECENT_FILTER_LABELS: Record<RecentFilter, string> = {
    all: t("dashboard.recent.tabAll"),
    upcoming: t("dashboard.recent.tabUpcoming"),
    past: t("dashboard.recent.tabPast"),
  };

  const firstName = data.profile.fullName.trim().split(/\s+/)[0];
  const now = Date.now();
  const upcoming = data.appointments
    .filter(isUpcomingAppointment)
    .sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
    );
  const next = upcoming[0];
  const doneSessions = data.sessions.filter((s) => s.status === "done").length;
  const totalSessions = data.sessions.length;
  const unpaidInvoices = data.invoices.filter((i) => i.status === "unpaid");
  const balance = unpaidInvoices.reduce((sum, i) => sum + i.amount, 0);
  const unread = data.messages.filter((m) => !m.isRead);

  const countdown = next ? panelCountdown(next.startAt) : null;
  const untilText = countdown
    ? countdown.past
      ? t("dashboard.next.today")
      : countdown.days === 0
        ? t("dashboard.next.soon")
        : t("dashboard.next.until", {
            d: panelNumber(countdown.days, locale),
            h: panelNumber(countdown.hours, locale),
          })
    : "";

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    clinicContact.mapsQuery
  )}`;

  const quickItems: {
    label: string;
    icon: LucideIcon;
    action: () => void;
  }[] = [
    { label: t("dashboard.quick.book"), icon: CalendarPlus, action: onBook },
    { label: t("dashboard.quick.pay"), icon: Wallet, action: () => onNavigate("invoices") },
    { label: t("dashboard.quick.plan"), icon: ListChecks, action: () => onNavigate("treatment") },
    { label: t("dashboard.quick.message"), icon: MessageSquarePlus, action: () => onNavigate("messages") },
    { label: t("dashboard.quick.records"), icon: History, action: () => onNavigate("appointments") },
    { label: t("dashboard.quick.emergency"), icon: PhoneCall, action: () => onNavigate("support") },
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <PanelPageHeader
        title={t("dashboard.title")}
        subtitle={`${t("dashboard.welcome", { name: firstName })} ${t(
          "dashboard.welcomeSub"
        )}`}
        action={
          <Button variant="outline" onClick={onBackToSite} className="shrink-0">
            <BackIcon className="me-2 size-4" aria-hidden="true" />
            {t("backToSite")}
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PanelStatCard
          icon={CalendarCheck}
          tone="gold"
          label={t("dashboard.stats.upcoming")}
          value={panelNumber(upcoming.length, locale)}
          hint={
            next
              ? t("dashboard.stats.upcomingHint", {
                  date: panelDate(next.startAt, locale),
                })
              : undefined
          }
        />
        <PanelStatCard
          icon={Stethoscope}
          tone="green"
          label={t("dashboard.stats.sessions")}
          value={panelNumber(Math.max(totalSessions - doneSessions, 0), locale)}
          hint={t("dashboard.stats.sessionsHint", {
            done: panelNumber(doneSessions, locale),
          })}
        />
        <PanelStatCard
          icon={Wallet}
          tone="gold"
          label={t("dashboard.stats.balance")}
          value={panelCurrency(balance, locale)}
          valueClassName="text-xl sm:text-2xl"
          hint={
            unpaidInvoices.length
              ? t("dashboard.stats.balanceHint", {
                  count: panelNumber(unpaidInvoices.length, locale),
                })
              : t("dashboard.stats.allSettled")
          }
        />
        <PanelStatCard
          icon={MessageCircle}
          tone="green"
          label={t("dashboard.stats.unread")}
          value={panelNumber(unread.length, locale)}
          hint={t("dashboard.stats.unreadHint")}
        />
      </div>

      {/* Next appointment + quick actions */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="relative overflow-hidden border-border/60 bg-card/70 shadow-card lg:col-span-2">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 start-1/3 h-48 w-48 rounded-full bg-gold/10 blur-3xl"
          />
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-black">
              {t("dashboard.next.title")}
            </CardTitle>
            {next && (
              <StatusBadge
                tone={appointmentStatusTone[next.status]}
                withDot={next.status === "pending_payment"}
              >
                {t(`status.${next.status}`)}
              </StatusBadge>
            )}
          </CardHeader>
          <CardContent className="space-y-5 p-6 pt-0">
            {next ? (
              <>
                <div className="flex flex-col gap-5 sm:flex-row">
                  <div className="flex min-w-28 flex-col items-center justify-center rounded-2xl bg-gold/10 px-6 py-4 ring-1 ring-gold/30">
                    <span className="text-sm font-bold text-gold-soft">
                      {panelWeekday(next.startAt, locale)}
                    </span>
                    <span className="text-4xl font-black text-gold">
                      {panelDay(next.startAt, locale)}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {panelMonth(next.startAt, locale)}{" "}
                      {panelYear(next.startAt, locale)}
                    </span>
                    <span className="mt-1 text-xs font-bold text-gold">
                      {panelTime(next.startAt, locale)}
                    </span>
                  </div>
                  <div className="flex-1 space-y-2.5 text-sm">
                    <p className="text-lg font-extrabold">{next.service}</p>
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Stethoscope className="size-4 text-gold" aria-hidden="true" />
                      <span>{t("dashboard.next.doctor")}: </span>
                      <span className="font-bold text-foreground">
                        {next.doctor}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Timer className="size-4 text-gold" aria-hidden="true" />
                      <span>
                        {t("dashboard.next.durationValue", {
                          n: panelNumber(next.durationMin, locale),
                        })}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="size-4 text-gold" aria-hidden="true" />
                      <span>{data.clinic.address}</span>
                    </p>
                    <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-gold ring-1 ring-gold/25">
                      <CalendarClock className="size-4" aria-hidden="true" />
                      {untilText}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  {/* Reschedule (audit §8E + P1): the change menu's first item
                      performs the REAL cancellation (backend call, Orchard
                      cancellation policy + refund rules apply) and then opens
                      the booking form for the replacement slot; the second
                      item routes to support for a manual reschedule message. */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="gold" disabled={action.isPending}>
                        <CalendarClock className="me-2 size-4" aria-hidden="true" />
                        {t("dashboard.next.change")}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="w-64 data-[state=open]:animate-menu-spring-in data-[state=closed]:animate-menu-spring-out"
                    >
                      <DropdownMenuItem
                        onClick={() => setConfirmingChange(true)}
                        disabled={action.isPending}
                        className="gap-2.5 py-2.5"
                      >
                        <CalendarPlus className="size-4 text-gold" aria-hidden="true" />
                        {t("dashboard.next.changeBook")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onNavigate("support")}
                        className="gap-2.5 py-2.5"
                      >
                        <MessageSquarePlus className="size-4 text-gold" aria-hidden="true" />
                        {t("dashboard.next.changeSupport")}
                      </DropdownMenuItem>
                      <p className="px-3 pb-2 pt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {t("dashboard.next.changeHint")}
                      </p>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button variant="outline" asChild>
                    <a href={mapsHref} target="_blank" rel="noreferrer">
                      <MapPin className="me-2 size-4" aria-hidden="true" />
                      {t("dashboard.next.route")}
                    </a>
                  </Button>
                </div>
              </>
            ) : (
              <PanelEmpty
                icon={CalendarCheck}
                text={t("dashboard.next.noUpcoming")}
                className="py-8"
              />
            )}
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-card">
          <CardHeader className="space-y-0">
            <CardTitle className="text-lg font-black">
              {t("dashboard.quick.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 p-6 pt-0">
            {quickItems.map(({ label, icon: Icon, action }) => (
              <button
                key={label}
                type="button"
                data-mgb=""
                onClick={action}
                className="group flex flex-col items-center gap-2.5 rounded-xl border border-border/60 bg-background/40 p-4 text-center text-xs font-bold text-muted-foreground transition-[transform,border-color,background-color,color,box-shadow] duration-200 ease-smooth hover:-translate-y-0.5 hover:border-gold/50 hover:bg-gold/10 hover:text-gold hover:shadow-gold sm:p-5 sm:text-sm"
              >
                <Icon
                  className="size-5 text-gold/80 transition-colors duration-300 group-hover:text-gold"
                  aria-hidden="true"
                />
                <span className="leading-snug">{label}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent appointments + latest messages */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="min-w-0 border-border/60 bg-card/70 shadow-card lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-black">
              {t("dashboard.recent.title")}
            </CardTitle>
            {/* Phase 20 §1: ghost keeps the text-link look but joins the
                shared mobile Glass system (blur + gloss + 44px target). */}
            <Button
              variant="ghost"
              size="sm"
              className="-me-2 h-auto px-3 py-1.5 text-gold"
              onClick={() => onNavigate("appointments")}
            >
              {t("dashboard.recent.viewAll")}
            </Button>
          </CardHeader>
          <CardContent className="p-6 pt-0">
            {/* Fix 3 — the same RTL-safe iOS SegmentedControl as the
                appointments view (sliding layoutId thumb; the glisse Tabs
                thumb had no RTL handling and landed under the wrong filter
                on this RTL site). The table below renders `appliedFilter`
                so the list updates only once the thumb has landed. */}
            <SegmentedControl
              ariaLabel={t("dashboard.recent.title")}
              variant="radio"
              layoutId="dashboard-appointments-filter"
              className="w-full max-w-xs"
              options={RECENT_FILTERS.map((f) => ({
                value: f,
                label: RECENT_FILTER_LABELS[f],
              }))}
              value={recentFilter}
              onValueChange={(v) => setRecentFilter(v as RecentFilter)}
            />
            <div className="mt-4">
              <AppointmentsTable
                rows={filterAppointments(data.appointments, appliedFilter).slice(
                  0,
                  4
                )}
                showDuration={false}
                showTime={false}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-card">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-black">
              {t("dashboard.messagesCard.title")}
            </CardTitle>
            {/* Phase 20 §1: ghost keeps the text-link look but joins the
                shared mobile Glass system (blur + gloss + 44px target). */}
            <Button
              variant="ghost"
              size="sm"
              className="-me-2 h-auto px-3 py-1.5 text-gold"
              onClick={() => onNavigate("messages")}
            >
              {t("dashboard.recent.viewAll")}
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 p-6 pt-0">
            {unread.length ? (
              unread.slice(0, 3).map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  data-mgb=""
                  onClick={() => onNavigate("messages")}
                  className="w-full rounded-xl border border-gold/30 bg-gold/5 p-3.5 text-start transition-[border-color,background-color] duration-300 ease-smooth hover:border-gold/60 hover:bg-gold/10"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold">
                      {msg.subject}
                    </span>
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 animate-pulse rounded-full bg-gold"
                    />
                  </span>
                  <span className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="truncate">{msg.sender}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">
                      {panelTimeAgo(msg.createdAt, locale)}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <PanelEmpty
                icon={MessageCircle}
                text={
                  data.messages.length
                    ? t("dashboard.messagesCard.empty")
                    : t("dashboard.messagesCard.emptyAll")
                }
                className="py-6"
              />
            )}
            {unread.length > 3 && (
              <p className="text-center text-xs text-muted-foreground">
                {t("dashboard.messagesCard.more", {
                  count: panelNumber(unread.length - 3, locale),
                })}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Reschedule = cancel (real backend call, Orchard policy applies) + rebook */}
      <AlertDialog open={confirmingChange} onOpenChange={setConfirmingChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dashboard.next.changeConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.next.changeConfirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={action.isPending}>
              {t("dashboard.next.changeConfirmCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={action.isPending}
              onClick={(event) => {
                event.preventDefault(); // keep the dialog open until the backend answers
                if (!next) return;
                action.mutate(
                  { type: "appointment.cancel", id: next.id },
                  {
                    onSuccess: () => {
                      setConfirmingChange(false);
                      toast.success(t("dashboard.next.changeCancelledToast"));
                      onBook(); // open the real booking form for the replacement
                    },
                    onError: (error: Error) => {
                      setConfirmingChange(false);
                      const key =
                        error.message === "APPOINTMENT_TOO_LATE"
                          ? "dashboard.next.changeTooLate"
                          : "dashboard.next.changeFailed";
                      toast.error(t(key));
                    },
                  }
                );
              }}
            >
              {t("dashboard.next.changeConfirmAccept")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
