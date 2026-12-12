import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getOrchardAdminDoctors } from "@/lib/orchard";
import { PageHeader } from "@/components/admin/page-header";
import { ContentEditor } from "@/components/admin/content-editor";

export const dynamic = "force-dynamic";

/**
 * Edit a doctor from the Orchard admin list (audit §3 single source of
 * truth). doctorUserId is surfaced as LinkedUserId so the linked account —
 * and therefore booking eligibility — is explicitly manageable.
 */
export default async function EditDoctorPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.editor" });
  const { status, doctors } = await getOrchardAdminDoctors();
  const item =
    status === 200 ? doctors.find((d) => d.contentItemId === id) : undefined;

  if (!item) notFound();

  const initial = {
    nameFa: item.nameFa || item.fullName || "",
    nameEn: item.nameEn ?? "",
    nameAr: item.nameAr ?? "",
    specialtyFa: item.specialtyFa || item.specialty || "",
    specialtyEn: item.specialtyEn ?? "",
    specialtyAr: item.specialtyAr ?? "",
    subSpecialty: item.subSpecialty ?? "",
    bioFa: item.bioFa || item.bio || "",
    bioEn: item.bioEn ?? "",
    bioAr: item.bioAr ?? "",
    image: item.photoUrl || "/images/doctor-1.png",
    experienceYears: item.experienceYears ?? "",
    pricePerVisit: item.pricePerVisit ?? "",
    linkedUserId: item.doctorUserId ?? "",
    order: item.order ?? 0,
    published: item.published ?? true,
  };

  return (
    <>
      <PageHeader title={t("editDoctorTitle")} subtitle={t("subtitle")} />
      <ContentEditor
        entity="doctors"
        mode="edit"
        id={item.contentItemId}
        initial={initial}
      />
    </>
  );
}
