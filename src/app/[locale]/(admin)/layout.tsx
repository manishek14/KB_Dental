import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { requireAdminUser } from "@/lib/auth/session";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // Server-side authorization: only real manager roles may render ANY admin
  // page. Patients and anonymous visitors are bounced to the login screen.
  const admin = await requireAdminUser();
  if (!admin) {
    redirect(`/${locale}/login`);
  }

  return <AdminShell>{children}</AdminShell>;
}
