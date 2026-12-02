"use client";

import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppointmentsTable } from "@/components/panel/appointments-table";
import {
  PanelPageHeader,
  filterAppointments,
} from "@/components/panel/panel-ui";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";

export function AppointmentsView({
  data,
  onBook,
}: {
  data: PanelOverview;
  onBook: () => void;
}) {
  const t = useTranslations("panel");
  const cancelAction = usePanelAction();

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
          <Tabs defaultValue="all">
            <TabsList className="w-full max-w-sm">
              <TabsTrigger value="all" className="flex-1">
                {t("appointments.filterAll")}
              </TabsTrigger>
              <TabsTrigger value="upcoming" className="flex-1">
                {t("appointments.filterUpcoming")}
              </TabsTrigger>
              <TabsTrigger value="past" className="flex-1">
                {t("appointments.filterPast")}
              </TabsTrigger>
            </TabsList>
            {(["all", "upcoming", "past"] as const).map((tab) => (
              <TabsContent key={tab} value={tab} className="mt-4">
                <AppointmentsTable
                  rows={filterAppointments(data.appointments, tab)}
                  onCancel={handleCancel}
                />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
