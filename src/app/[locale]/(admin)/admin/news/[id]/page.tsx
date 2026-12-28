import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contentArticle } from "@/db/schema";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export const dynamic = "force-dynamic";

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });
  const item = await db
    .select()
    .from(contentArticle)
    .where(eq(contentArticle.id, id))
    .get();

  if (!item) notFound();

  return (
    <>
      <PageHeader title={t("editArticleTitle")} subtitle={t("subtitle")} />
      <ContentEditor entity="news" mode="edit" id={item.id} initial={item} />
    </>
  );
}
