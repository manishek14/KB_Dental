import { getTranslations, setRequestLocale } from "next-intl/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { contactMessage } from "@/db/schema";
import { formatDate } from "@/lib/utils/format-date";
import { PageHeader } from "@/components/admin/page-header";
import { MessagesInbox, type MessageView } from "@/components/admin/messages-inbox";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.messages" });

  const items = await db
    .select()
    .from(contactMessage)
    .orderBy(desc(contactMessage.createdAt));

  const messages: MessageView[] = items.map((item) => ({
    id: item.id,
    name: item.name,
    phone: item.phone,
    email: item.email,
    subject: item.subject,
    body: item.body,
    isRead: item.isRead,
    dateLabel: formatDate(item.createdAt, locale),
  }));

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <MessagesInbox messages={messages} />
    </>
  );
}
