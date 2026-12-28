import { Plus, Star } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { desc } from "drizzle-orm";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { contentArticle } from "@/db/schema";
import { formatDate } from "@/lib/utils/format-date";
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

export default async function AdminNewsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.list" });
  const tp = await getTranslations({ locale, namespace: "pages.news.categories" });

  const items = await db
    .select()
    .from(contentArticle)
    .orderBy(desc(contentArticle.publishedAt), desc(contentArticle.createdAt));

  const newButton = (
    <Button asChild variant="gold" className="font-bold shadow-gold">
      <Link href="/admin/news/new">
        <Plus className="me-2 size-4" aria-hidden="true" />
        {t("newArticle")}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("newsTitle")}
        subtitle={t("newsSub")}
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
              <Table className="min-w-[50rem]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("title")}</TableHead>
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("date")}</TableHead>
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
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-border text-muted-foreground"
                        >
                          {tp(item.categoryKey)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDate(item.publishedAt, locale)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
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
                          {item.isFeatured ? (
                            <Badge
                              variant="outline"
                              className="border-gold bg-gold/15 font-bold text-gold"
                            >
                              <Star
                                className="me-1 size-3 fill-gold"
                                aria-hidden="true"
                              />
                              {t("featuredYes")}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-end">
                        <RowActions
                          entity="news"
                          id={item.id}
                          published={item.published}
                          editHref={`/admin/news/${item.id}`}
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
