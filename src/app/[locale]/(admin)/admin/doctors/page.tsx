import { Plus, ServerOff } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getOrchardAdminDoctors } from "@/lib/orchard";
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
 * Admin doctors list (audit §3 single source of truth).
 * Reads the Orchard admin list (drafts included). The linked-account state
 * (doctorUserId) is displayed explicitly: a doctor without a linked account
 * cannot take bookings (slots and working hours are keyed by that account).
 */
export default async function AdminDoctorsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.list" });
  const numberFormat = new Intl.NumberFormat(locale);

  const { status, doctors } = await getOrchardAdminDoctors();
  const items =
    status === 200
      ? [...doctors].sort(
          (a, b) => (a.order ?? 999) - (b.order ?? 999)
        )
      : [];

  const newButton = (
    <Button asChild variant="gold" className="font-bold shadow-gold">
      <Link href="/admin/doctors/new">
        <Plus className="me-2 size-4" aria-hidden="true" />
        {t("newDoctor")}
      </Link>
    </Button>
  );

  if (status !== 200) {
    return (
      <>
        <PageHeader
          title={t("doctorsTitle")}
          subtitle={t("doctorsSub")}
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
        title={t("doctorsTitle")}
        subtitle={t("doctorsSub")}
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
                    <TableHead>{t("specialty")}</TableHead>
                    <TableHead>{t("bookable")}</TableHead>
                    <TableHead>{t("order")}</TableHead>
                    <TableHead>{t("status")}</TableHead>
                    <TableHead className="text-end">{t("actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const bookable = Boolean(item.doctorUserId);
                    return (
                      <TableRow key={item.contentItemId}>
                        <TableCell className="max-w-56 truncate font-bold">
                          {pickLocalized(item, "name", locale)}
                        </TableCell>
                        <TableCell className="max-w-44 truncate text-muted-foreground">
                          {pickLocalized(item, "specialty", locale)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              bookable
                                ? "border-gold/40 bg-gold/10 text-gold"
                                : "border-border text-muted-foreground"
                            }
                            title={item.doctorUserId ?? undefined}
                          >
                            {bookable ? t("bookableYes") : t("bookableNo")}
                          </Badge>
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
                            entity="clinic/doctors"
                            id={item.contentItemId}
                            published={item.published ?? false}
                            editHref={`/admin/doctors/${item.contentItemId}`}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
