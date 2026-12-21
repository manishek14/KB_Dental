"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AppointmentsTable } from "@/components/panel/appointments-table";
import {
  PanelPageHeader,
  filterAppointments,
} from "@/components/panel/panel-ui";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";

type AppointmentFilter = "all" | "upcoming" | "past";

const APPOINTMENT_FILTERS: AppointmentFilter[] = [
  "all",
  "upcoming",
  "past",
];

export function AppointmentsView({
  data,
  onBook,
}: {
  data: PanelOverview;
  onBook: () => void;
}) {
  const t = useTranslations("panel");
  const cancelAction = usePanelAction();
  /* Single source of truth for the filter (the segmented control itself).
     The LIST applies the filter only after the thumb's slide settles, so the
     selection animates first and the table updates once it has (iOS feel).
     `applied` is a delayed mirror for the table — never a second control. */
  const [filter, setFilter] = useState<AppointmentFilter>("all");
  const [applied, setApplied] = useState<AppointmentFilter>("all");
  const settleTimer = useRef<number | null>(null);

  useEffect(() => {
    if (filter === applied) return;
    /* Fallback in case onAnimationComplete does not fire (reduced motion,
       headless snapshots). */
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setApplied(filter), 350);
    return () => {
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
    };
  }, [filter, applied]);

  const FILTER_LABELS: Record<AppointmentFilter, string> = {
    all: t("appointments.filterAll"),
    upcoming: t("appointments.filterUpcoming"),
    past: t("appointments.filterPast"),
  };

  async function handleCancel(appointment: { id: string }) {
    try {
      await cancelAction.mutateAsync({
        type: "appointment.cancel",
        id: appointment.id,
      });
      toast.success(t("appointments.cancelSuccess"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("APPOINTMENT_TOO_LATE")) {
        toast.error(t("appointments.cancelTooLate"));
      } else if (message.includes("APPOINTMENT_INVALID_STATUS")) {
        toast.error(t("appointments.cancelInvalidStatus"));
      } else {
        toast.error(t("appointments.cancelFailed"));
      }
      throw error;
    }
  }

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("appointments.title")}
        subtitle={t("appointments.subtitle")}
        action={
          // Owner §3 — this CTA is NOT the form submit: it must ALWAYS be
          // full vivid gold (the mobile glass tint override is cancelled)
          // and give a short pressed spring (scale + opacity, ~150–200ms)
          // with no layout shift — transform only, glass rim intact.
          <Button
            variant="gold"
            onClick={onBook}
            className="shrink-0 bg-gold! max-lg:active:scale-[0.97]! max-lg:active:opacity-90! max-lg:transition-all! max-lg:duration-150!"
          >
            <CalendarPlus className="me-2 size-4" aria-hidden="true" />
            {t("appointments.new")}
          </Button>
        }
      />

      {/* min-w-0: lets the card shrink inside the grid so the table's
          overflow-x-auto wrapper actually scrolls on narrow viewports. */}
      <Card className="min-w-0 border-border/60 bg-card/70 shadow-card">
        <CardContent className="p-4 sm:p-6">
          {/* One control on mobile AND desktop (fix 3): project iOS-style
              SegmentedControl — role=radiogroup + aria-checked, sliding
              layoutId thumb (RTL-safe by construction, unlike the glisse
              tab thumb which had no RTL handling). The table below applies
              `applied` (the settled filter), so the list updates only after
              the thumb lands. View state only — no API/booking logic touched. */}
          <SegmentedControl
            ariaLabel={t("appointments.title")}
            variant="radio"
            layoutId="appointments-filter"
            className="w-full max-w-md"
            options={APPOINTMENT_FILTERS.map((f) => ({
              value: f,
              label: FILTER_LABELS[f],
            }))}
            value={filter}
            onValueChange={(v) => setFilter(v as AppointmentFilter)}
          />
          <div className="mt-4">
            <AppointmentsTable
              rows={filterAppointments(data.appointments, applied)}
              onCancel={handleCancel}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
