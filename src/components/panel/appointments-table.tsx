"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Button } from "@/components/ui/button";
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
  onCancel,
}: {
  rows: PanelAppointmentData[];
  showDuration?: boolean;
  showTime?: boolean;
  emptyText?: string;
  /** When provided, cancellable rows (pending/confirmed) get a cancel button. */
  onCancel?: (appointment: PanelAppointmentData) => Promise<void>;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const [cancelTarget, setCancelTarget] = useState<PanelAppointmentData | null>(
    null
  );
  const [cancelling, setCancelling] = useState(false);

  if (!rows.length) {
    return <PanelEmpty text={emptyText ?? t("appointments.empty")} />;
  }

  const isCancellable = (row: PanelAppointmentData) =>
    row.status === "pending_payment" || row.status === "confirmed";

  const confirmCancel = async () => {
    if (!cancelTarget || !onCancel) return;
    setCancelling(true);
    try {
      await onCancel(cancelTarget);
    } finally {
      setCancelling(false);
      setCancelTarget(null);
    }
  };

  return (
    <>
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
              {onCancel && (
                <TableHead className="text-start">
                  <span className="sr-only">{t("appointments.cancel")}</span>
                </TableHead>
              )}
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
                {onCancel && (
                  <TableCell>
                    {isCancellable(row) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-destructive hover:text-destructive"
                        onClick={() => setCancelTarget(row)}
                        aria-label={t("appointments.cancel")}
                      >
                        <XCircle className="size-4" aria-hidden="true" />
                        {t("appointments.cancel")}
                      </Button>
                    ) : null}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !cancelling) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("appointments.cancelTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("appointments.cancelDescription", {
                code: cancelTarget?.code ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>
              {t("appointments.cancelKeep")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void confirmCancel();
              }}
              disabled={cancelling}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {cancelling ? (
                <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {t("appointments.cancelConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
