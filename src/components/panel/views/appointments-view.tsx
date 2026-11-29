"use client";

import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppointmentsTable } from "@/components/panel/appointments-table";
import {
  PanelPageHeader,
  filterAppointments,
} from "@/components/panel/panel-ui";
import type { PanelOverview } from "@/lib/panel-types";

export function AppointmentsView({
  data,
  onBook,
}: {
  data: PanelOverview;
  onBook: () => void;
}) {
  const t = useTranslations("panel");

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

      <Card className="border-border/60 bg-card/70 shadow-card">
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
                <AppointmentsTable rows={filterAppointments(data.appointments, tab)} />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
