import { Plus } from "lucide-react";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { asc, desc } from "drizzle-orm";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { contentGallery } from "@/db/schema";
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

export default async function AdminGalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.list" });
  const tp = await getTranslations({
    locale,
    namespace: "pages.gallery.categories",
  });
  const numberFormat = new Intl.NumberFormat(locale);

  const items = await db
    .select()
    .from(contentGallery)
    .orderBy(asc(contentGallery.order), desc(contentGallery.createdAt));

  const newButton = (
    <Button asChild variant="gold" className="font-bold shadow-gold">
      <Link href="/admin/gallery/new">
        <Plus className="me-2 size-4" aria-hidden="true" />
        {t("newGallery")}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("galleryTitle")}
        subtitle={t("gallerySub")}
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
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("order")}</TableHead>
                    <TableHead>{t("status")}</TableHead>
                    <TableHead className="text-end">{t("actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span className="flex items-center gap-3">
                          <span className="relative size-11 shrink-0 overflow-hidden rounded-input border border-border">
                            <Image
                              src={item.image}
                              alt=""
                              fill
                              sizes="44px"
                              className="object-cover"
                            />
                          </span>
                          <span className="font-bold">
                            {pickLocalized(item, "title", locale)}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-border text-muted-foreground"
                        >
                          {tp(item.categoryKey)}
                        </Badge>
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
                          entity="gallery"
                          id={item.id}
                          published={item.published}
                          editHref={`/admin/gallery/${item.id}`}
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
