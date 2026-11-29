import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export default async function NewGalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });

  return (
    <>
      <PageHeader title={t("newGalleryTitle")} subtitle={t("subtitle")} />
      <ContentEditor entity="gallery" mode="create" />
    </>
  );
}
