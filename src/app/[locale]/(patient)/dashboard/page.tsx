import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getSessionUser } from "@/lib/auth/session";
import { PatientPanelApp } from "@/components/panel/patient-panel-app";

export default async function PatientDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // The patient panel is personal data: require a signed-in session before
  // rendering the shell (the /api/panel endpoint enforces the same policy).
  const user = await getSessionUser();
  if (!user) {
    redirect(`/${locale}/login`);
  }

  return <PatientPanelApp />;
}
