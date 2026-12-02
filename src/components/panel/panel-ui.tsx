"use client";

import type { LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { PanelAppointmentStatus, PanelInvoiceStatus, PanelSessionStatus } from "@/lib/panel-types";
import {
  panelCode,
  panelDate,
  panelNumber,
  panelTime,
} from "@/lib/utils/panel-format";

/* ---------------------------------------------------------------------------
 * Shared primitives for the patient panel (status tones, cards, header).
 * ------------------------------------------------------------------------- */

export type StatusTone = "gold" | "green" | "red" | "muted";

const badgeToneClasses: Record<StatusTone, string> = {
  gold: "bg-gold/10 text-gold ring-gold/40",
  green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
  red: "bg-destructive/10 text-destructive ring-destructive/30",
  muted: "bg-muted text-muted-foreground ring-border",
};

const iconToneClasses: Record<StatusTone, string> = {
  gold: "bg-gold/10 text-gold ring-gold/30",
  green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
  red: "bg-destructive/10 text-destructive ring-destructive/30",
  muted: "bg-accent text-muted-foreground ring-border",
};

export function StatusBadge({
  tone,
  children,
  withDot = false,
}: {
  tone: StatusTone;
  children: React.ReactNode;
  withDot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1",
        badgeToneClasses[tone]
      )}
    >
      {withDot && (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-current"
        />
      )}
      {children}
    </span>
  );
}

export const appointmentStatusTone: Record<
  PanelAppointmentStatus,
  StatusTone
> = {
  confirmed: "green",
  pending_payment: "gold",
  completed: "muted",
  cancelled: "red",
};

export const invoiceStatusTone: Record<PanelInvoiceStatus, StatusTone> = {
  paid: "green",
  unpaid: "gold",
};

export const sessionStatusTone: Record<PanelSessionStatus, StatusTone> = {
  done: "green",
  upcoming: "gold",
  planned: "muted",
};

export function PanelPageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-muted-foreground sm:text-base">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function PanelStatCard({
  icon: Icon,
  tone = "gold",
  label,
  value,
  hint,
  valueClassName,
}: {
  icon: LucideIcon;
  tone?: StatusTone;
  label: string;
  value: string;
  hint?: string;
  valueClassName?: string;
}) {
  return (
    <Card className="border-border/60 bg-card/70 shadow-soft transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-gold/40 hover:shadow-gold">
      <CardContent className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0 space-y-1.5">
          <p className="truncate text-xs font-medium text-muted-foreground sm:text-sm">
            {label}
          </p>
          <p
            className={cn(
              "font-black leading-tight",
              valueClassName ?? "text-2xl sm:text-[1.75rem]"
            )}
          >
            {value}
          </p>
          {hint && (
            <p className="truncate text-xs text-muted-foreground">{hint}</p>
          )}
        </div>
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-xl ring-1",
            iconToneClasses[tone]
          )}
        >
          <Icon className="size-6" aria-hidden="true" />
        </span>
      </CardContent>
    </Card>
  );
}

export function PanelEmpty({
  icon: Icon,
  text,
  className,
}: {
  icon?: LucideIcon;
  text: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/70 bg-muted/30 px-6 py-10 text-center",
        className
      )}
    >
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-full bg-accent ring-1 ring-border">
          <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
        </span>
      )}
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

export function useInitials(): (name: string) => string {
  const locale = useLocale();
  return (name: string) => {
    const first = name.trim().split(/\s+/)[0] ?? "";
    return first ? first[0] : locale === "fa" ? "ب" : "B";
  };
}

/* ---------------------------------------------------------------------------
 * Appointment filtering helpers
 * ------------------------------------------------------------------------- */

export type AppointmentFilter = "all" | "upcoming" | "past";

export function isUpcomingAppointment(a: {
  startAt: string;
  status: PanelAppointmentStatus;
}): boolean {
  return (
    new Date(a.startAt).getTime() > Date.now() &&
    (a.status === "confirmed" || a.status === "pending_payment")
  );
}

export function filterAppointments<
  T extends { startAt: string; status: PanelAppointmentStatus },
>(rows: T[], filter: AppointmentFilter): T[] {
  if (filter === "all") return rows;
  if (filter === "upcoming") {
    return rows
      .filter(isUpcomingAppointment)
      .sort(
        (a, b) =>
          new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );
  }
  return rows
    .filter((row) => !isUpcomingAppointment(row))
    .sort(
      (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime()
    );
}

/* ---------------------------------------------------------------------------
 * Small display helpers reused across views
 * ------------------------------------------------------------------------- */

export function PanelCode({ value }: { value: string }) {
  const locale = useLocale();
  return (
    <span dir="ltr" className="inline-block font-bold text-gold">
      {panelCode(value, locale)}
    </span>
  );
}

export function PanelDateCell({ value }: { value: string }) {
  const locale = useLocale();
  return (
    <span className="whitespace-nowrap">{panelDate(value, locale)}</span>
  );
}

export function PanelTimeCell({ value }: { value: string }) {
  const locale = useLocale();
  return (
    <span className="whitespace-nowrap text-muted-foreground">
      {panelTime(value, locale)}
    </span>
  );
}

export function usePanelT() {
  return useTranslations("panel");
}
