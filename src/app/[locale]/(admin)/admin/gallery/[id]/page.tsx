import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contentGallery } from "@/db/schema";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export const dynamic = "force-dynamic";

export default async function EditGalleryPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });
  const item = await db
    .select()
    .from(contentGallery)
    .where(eq(contentGallery.id, id))
    .get();

  if (!item) notFound();

  return (
    <>
      <PageHeader title={t("editGalleryTitle")} subtitle={t("subtitle")} />
      <ContentEditor entity="gallery" mode="edit" id={item.id} initial={item} />
    </>
  );
}
