import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { MessagingCenter } from "@/components/admin/messaging-center";

export const dynamic = "force-dynamic";

/**
 * Owner round §13 — admin messaging center «ارسال پیام»: three channels
 * (ایمیل | پیامک | اعلان) over the real Orchard account list, with the
 * ghalatyab Persian spell-check font and «ترجمه خودکار» assists on every
 * message body. Channel gating lives server-side (see
 * src/app/api/admin/messaging/*): nothing is ever simulated — an
 * unconfigured channel refuses loudly and its send button stays disabled.
 */
export default async function AdminMessagingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({
    locale,
    namespace: "admin.messaging",
  });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <MessagingCenter />
    </>
  );
}
