import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export const dynamic = "force-dynamic";

export default async function EditDoctorPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });
  const item = await db.contentDoctor.findUnique({ where: { id } });

  if (!item) notFound();

  return (
    <>
      <PageHeader title={t("editDoctorTitle")} subtitle={t("subtitle")} />
      <ContentEditor entity="doctors" mode="edit" id={item.id} initial={item} />
    </>
  );
}
