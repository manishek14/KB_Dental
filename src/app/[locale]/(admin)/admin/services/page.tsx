import { Plus, ServerOff } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getOrchardAdminServices } from "@/lib/orchard";
import { pickLocalized } from "@/lib/utils/localize";
import { PageHeader } from "@/components/admin/page-header";
import { RowActions } from "@/components/admin/row-actions";
import { Badge } from "@/components/ui/badge";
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

export const dynamic = "force-dynamic";

/**
 * Admin services list (audit §3 single source of truth).
 * Reads the Orchard admin list (drafts included) — the SAME content the
 * booking form reads, so creating/editing/unpublishing here is immediately
 * reflected in the appointment form.
 */
export default async function AdminServicesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.list" });
  const numberFormat = new Intl.NumberFormat(locale);

  const { status, services } = await getOrchardAdminServices();
  const items =
    status === 200
      ? [...services].sort(
          (a, b) => (a.order ?? 999) - (b.order ?? 999)
        )
      : [];

  const newButton = (
    <Button asChild variant="gold" className="font-bold shadow-gold">
      <Link href="/admin/services/new">
        <Plus className="me-2 size-4" aria-hidden="true" />
        {t("newService")}
      </Link>
    </Button>
  );

  if (status !== 200) {
    return (
      <>
        <PageHeader
          title={t("servicesTitle")}
          subtitle={t("servicesSub")}
          action={null}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <ServerOff className="size-8 text-destructive" aria-hidden="true" />
            <p className="text-muted-foreground" role="alert">
              {t("orchardUnavailable")}
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t("servicesTitle")}
        subtitle={t("servicesSub")}
        action={items.length > 0 ? newButton : null}
      />

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="text-muted-foreground">{t("empty")}</p>
            {newButton}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="min-w-[46rem]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("title")}</TableHead>
                    <TableHead>{t("durationPrice")}</TableHead>
                    <TableHead>{t("order")}</TableHead>
                    <TableHead>{t("status")}</TableHead>
                    <TableHead className="text-end">{t("actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.contentItemId}>
                      <TableCell className="max-w-64 truncate font-bold">
                        {pickLocalized(item, "title", locale)}
                      </TableCell>
                      <TableCell
                        dir="ltr"
                        className="text-start text-muted-foreground"
                      >
                        {item.durationMinutes ?? "—"}
                        {" · "}
                        {item.price !== null && item.price !== undefined
                          ? numberFormat.format(item.price)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {numberFormat.format(item.order ?? 0)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            item.published
                              ? "border-gold/40 bg-gold/10 text-gold"
                              : "border-border text-muted-foreground"
                          }
                        >
                          {item.published ? t("publishedYes") : t("publishedNo")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <RowActions
                          entity="clinic/services"
                          id={item.contentItemId}
                          published={item.published ?? false}
                          editHref={`/admin/services/${item.contentItemId}`}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
