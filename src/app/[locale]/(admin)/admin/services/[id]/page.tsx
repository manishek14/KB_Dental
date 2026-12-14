import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getOrchardAdminServices } from "@/lib/orchard";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export const dynamic = "force-dynamic";

/**
 * Edit a service from the Orchard admin list (audit §3 single source of
 * truth). The Orchard DTO is mapped into the editor's trilingual shape;
 * …Fa fields already fall back server-side to DisplayText / single-language
 * values for legacy items.
 */
export default async function EditServicePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });
  const { status, services } = await getOrchardAdminServices();
  const item =
    status === 200 ? services.find((s) => s.contentItemId === id) : undefined;

  if (!item) notFound();

  const initial = {
    titleFa: item.titleFa || item.title || "",
    titleEn: item.titleEn ?? "",
    titleAr: item.titleAr ?? "",
    descFa: item.descFa || item.shortDescription || "",
    descEn: item.descEn ?? "",
    descAr: item.descAr ?? "",
    icon: item.icon || "Sparkles",
    durationMin: item.durationMinutes ?? "",
    price: item.price ?? "",
    order: item.order ?? 0,
    published: item.published ?? true,
  };

  return (
    <>
      <PageHeader title={t("editServiceTitle")} subtitle={t("subtitle")} />
      <ContentEditor
        entity="services"
        mode="edit"
        id={item.contentItemId}
        initial={initial}
      />
    </>
  );
}
