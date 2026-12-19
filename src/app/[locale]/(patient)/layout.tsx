import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getSessionUser, isAdminUser } from "@/lib/auth/session";
import "glisse/styles.css";

export default async function PatientLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // Fix 7: role-separated areas. A signed-in Administrator (or any admin
  // role) landing on a patient surface is bounced to their own area.
  // Anonymous visitors and patients render normally (pages handle their
  // own signed-out states).
  const user = await getSessionUser();
  if (user && isAdminUser(user)) {
    redirect(`/${locale}/admin`);
  }

  return (
    <div className="min-h-screen bg-background">{children}</div>
  );
}
