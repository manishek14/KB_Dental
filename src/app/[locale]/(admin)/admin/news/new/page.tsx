import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export default async function NewArticlePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });

  return (
    <>
      <PageHeader title={t("newArticleTitle")} subtitle={t("subtitle")} />
      <ContentEditor entity="news" mode="create" />
    </>
  );
}
