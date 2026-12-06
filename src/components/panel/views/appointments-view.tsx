"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { SegmentedControl as GlassSegmented } from "glisse";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  const [filter, setFilter] = useState<AppointmentFilter>("all");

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
          <Button variant="gold" onClick={onBook} className="shrink-0">
            <CalendarPlus className="me-2 size-4" aria-hidden="true" />
            {t("appointments.new")}
          </Button>
        }
      />

      {/* min-w-0: lets the card shrink inside the grid so the table's
          overflow-x-auto wrapper actually scrolls on narrow viewports. */}
      <Card className="min-w-0 border-border/60 bg-card/70 shadow-card">
        <CardContent className="p-6">
          {/* Shared filter state; only the trigger UI differs: Glisse glass
              segmented control on mobile (< lg), Radix tabs on desktop —
              desktop appearance is unchanged (Stage D). View state only —
              no API/booking logic touched. */}
          <div className="lg:hidden">
            <GlassSegmented
              aria-label={t("appointments.title")}
              className="w-full"
              size="md"
              items={APPOINTMENT_FILTERS.map((f) => ({
                value: f,
                label: FILTER_LABELS[f],
              }))}
              value={filter}
              onValueChange={(v) => setFilter(v as AppointmentFilter)}
            />
          </div>
          <div className="hidden lg:block">
            <Tabs
              value={filter}
              onValueChange={(v) => setFilter(v as AppointmentFilter)}
            >
              <TabsList className="w-full max-w-sm">
                {APPOINTMENT_FILTERS.map((f) => (
                  <TabsTrigger key={f} value={f} className="flex-1">
                    {FILTER_LABELS[f]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <div className="mt-4">
            <AppointmentsTable
              rows={filterAppointments(data.appointments, filter)}
              onCancel={handleCancel}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
