import { Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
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

export default async function AdminServicesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.list" });
  const numberFormat = new Intl.NumberFormat(locale);

  const items = await db.contentService.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "desc" }],
  });

  const newButton = (
    <Button asChild variant="gold" className="font-bold shadow-gold">
      <Link href="/admin/services/new">
        <Plus className="me-2 size-4" aria-hidden="true" />
        {t("newService")}
      </Link>
    </Button>
  );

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
                    <TableHead>{t("slug")}</TableHead>
                    <TableHead>{t("order")}</TableHead>
                    <TableHead>{t("status")}</TableHead>
                    <TableHead className="text-end">{t("actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="max-w-64 truncate font-bold">
                        {pickLocalized(item, "title", locale)}
                      </TableCell>
                      <TableCell
                        dir="ltr"
                        className="text-start text-muted-foreground"
                      >
                        {item.slug}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {numberFormat.format(item.order)}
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
                          entity="services"
                          id={item.id}
                          published={item.published}
                          editHref={`/admin/services/${item.id}`}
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
