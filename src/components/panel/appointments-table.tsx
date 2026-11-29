"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PanelEmpty, StatusBadge, appointmentStatusTone } from "./panel-ui";
import type { PanelAppointmentData } from "@/lib/panel-types";
import {
  panelDate,
  panelNumber,
  panelTime,
} from "@/lib/utils/panel-format";

export function AppointmentsTable({
  rows,
  showDuration = true,
  showTime = true,
  emptyText,
}: {
  rows: PanelAppointmentData[];
  showDuration?: boolean;
  showTime?: boolean;
  emptyText?: string;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();

  if (!rows.length) {
    return <PanelEmpty text={emptyText ?? t("appointments.empty")} />;
  }

  return (
    <div className="max-h-96 overflow-x-auto overflow-y-auto pb-1 [scrollbar-width:thin]">
      <Table>
        <TableHeader>
          <TableRow className="border-border/60 hover:bg-transparent">
            <TableHead className="whitespace-nowrap text-start">
              {t("appointments.cols.code")}
            </TableHead>
            <TableHead className="text-start">
              {t("appointments.cols.service")}
            </TableHead>
            <TableHead className="hidden text-start md:table-cell">
              {t("appointments.cols.doctor")}
            </TableHead>
            <TableHead className="whitespace-nowrap text-start">
              {t("appointments.cols.date")}
            </TableHead>
            {showTime && (
              <TableHead className="whitespace-nowrap text-start">
                {t("appointments.cols.time")}
              </TableHead>
            )}
            {showDuration && (
              <TableHead className="hidden text-start lg:table-cell">
                {t("appointments.cols.duration")}
              </TableHead>
            )}
            <TableHead className="text-start">
              {t("appointments.cols.status")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className="border-border/40">
              <TableCell dir="ltr" className="whitespace-nowrap text-start">
                <span className="font-bold text-gold">{row.code}</span>
              </TableCell>
              <TableCell className="font-medium">
                {row.service}
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">
                {row.doctor}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {panelDate(row.startAt, locale)}
              </TableCell>
              {showTime && (
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {panelTime(row.startAt, locale)}
                </TableCell>
              )}
              {showDuration && (
                <TableCell className="hidden text-muted-foreground lg:table-cell">
                  {t("appointments.durationValue", {
                    n: panelNumber(row.durationMin, locale),
                  })}
                </TableCell>
              )}
              <TableCell>
                <StatusBadge
                  tone={appointmentStatusTone[row.status]}
                  withDot={row.status === "pending_payment"}
                >
                  {t(`status.${row.status}`)}
                </StatusBadge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
