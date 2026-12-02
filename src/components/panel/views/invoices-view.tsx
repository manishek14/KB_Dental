"use client";

import { useState } from "react";
import { CircleCheck, Loader2, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PanelPageHeader,
  PanelStatCard,
  StatusBadge,
  invoiceStatusTone,
} from "@/components/panel/panel-ui";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";
import { panelCurrency, panelDate, panelNumber } from "@/lib/utils/panel-format";

export function InvoicesView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const action = usePanelAction();
  const [payingId, setPayingId] = useState<string | null>(null);

  const paid = data.invoices.filter((i) => i.status === "paid");
  const unpaid = data.invoices.filter((i) => i.status === "unpaid");
  const paidSum = paid.reduce((sum, i) => sum + i.amount, 0);
  const dueSum = unpaid.reduce((sum, i) => sum + i.amount, 0);

  const pay = (invoiceId: string, code: string) => {
    setPayingId(invoiceId);
    action.mutate(
      { type: "invoice.pay", id: invoiceId },
      {
        onSuccess: () => {
          setPayingId(null);
          toast.success(t("invoices.payToast", { code }));
        },
        onError: () => {
          setPayingId(null);
          toast.error(t("invoices.payError"));
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("invoices.title")}
        subtitle={t("invoices.subtitle")}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PanelStatCard
          icon={CircleCheck}
          tone="green"
          label={t("invoices.paidSum")}
          value={panelCurrency(paidSum, locale)}
          valueClassName="text-xl sm:text-2xl"
          hint={panelNumber(paid.length, locale)}
        />
        <PanelStatCard
          icon={Wallet}
          tone="gold"
          label={t("invoices.dueSum")}
          value={panelCurrency(dueSum, locale)}
          valueClassName="text-xl sm:text-2xl"
          hint={
            unpaid.length
              ? t("invoices.dueCount", {
                  count: panelNumber(unpaid.length, locale),
                })
              : t("invoices.noDue")
          }
        />
      </div>

      <Card className="min-w-0 border-border/60 bg-card/70 shadow-card">
        <CardContent className="p-6">
          <div className="overflow-x-auto pb-1">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="whitespace-nowrap text-start">
                    {t("invoices.cols.code")}
                  </TableHead>
                  <TableHead className="text-start">
                    {t("invoices.cols.title")}
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-start">
                    {t("invoices.cols.amount")}
                  </TableHead>
                  <TableHead className="hidden whitespace-nowrap text-start md:table-cell">
                    {t("invoices.cols.due")}
                  </TableHead>
                  <TableHead className="text-start">
                    {t("invoices.cols.status")}
                  </TableHead>
                  <TableHead className="hidden text-start sm:table-cell">
                    {t("invoices.cols.action")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.invoices.map((invoice) => (
                  <TableRow key={invoice.id} className="border-border/40">
                    <TableCell dir="ltr" className="whitespace-nowrap text-start">
                      <span className="font-bold text-gold">{invoice.code}</span>
                    </TableCell>
                    <TableCell className="font-medium">
                      {invoice.title}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-black">
                      {panelCurrency(invoice.amount, locale)}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                      {invoice.status === "unpaid"
                        ? invoice.dueAt
                          ? panelDate(invoice.dueAt, locale)
                          : "—"
                        : invoice.paidAt
                          ? panelDate(invoice.paidAt, locale)
                          : "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={invoiceStatusTone[invoice.status]}
                        withDot={invoice.status === "unpaid"}
                      >
                        {t(`status.${invoice.status}`)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {invoice.status === "unpaid" ? (
                        <Button
                          size="sm"
                          variant="gold"
                          disabled={payingId === invoice.id}
                          onClick={() => pay(invoice.id, invoice.code)}
                        >
                          {payingId === invoice.id && (
                            <Loader2
                              className="me-1.5 size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          {payingId === invoice.id
                            ? t("invoices.paying")
                            : t("invoices.pay")}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!unpaid.length && (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {t("invoices.noDue")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
