import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { eq } from "drizzle-orm";
import { requireAdminUser } from "@/lib/auth/session";
import { AdminShell } from "@/components/admin/admin-shell";
import { db } from "@/lib/db";
import { contactMessage } from "@/db/schema";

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

  // Owner round §17 — unread CONTACT-message count for the nav badge.
  // Contact submissions live in their own ContactMessage store (the
  // dedicated inbox under /admin/messages) and never mix into the Orchard
  // appointment lists; the badge is fail-soft (a DB hiccup renders no badge).
  let unreadMessages = 0;
  try {
    unreadMessages = await db.$count(
      contactMessage,
      eq(contactMessage.isRead, false)
    );
  } catch {
    // fail-soft: no badge on a DB hiccup
  }

  return <AdminShell unreadMessages={unreadMessages}>{children}</AdminShell>;
}
