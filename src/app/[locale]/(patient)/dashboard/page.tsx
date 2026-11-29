import { setRequestLocale } from "next-intl/server";
import { PatientPanelApp } from "@/components/panel/patient-panel-app";

export default async function PatientDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <PatientPanelApp />;
}
