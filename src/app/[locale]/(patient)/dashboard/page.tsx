import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CreditCard,
  FileText,
  MessagesSquare,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { patientFeatureKeys } from "@/lib/utils/constants";

const patientIcons = {
  appointments: CalendarCheck,
  records: FileText,
  invoices: CreditCard,
  messages: MessagesSquare,
} as const;

export default async function PatientDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "patient" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold">{t("dashboardTitle")}</h1>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">
          {t("dashboardDescription")}
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {patientFeatureKeys.map((key) => {
          const Icon = patientIcons[key];
          return (
            <Card key={key}>
              <CardContent className="flex items-center justify-between gap-4 p-6">
                <div className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                    <Icon className="size-6 text-gold" aria-hidden="true" />
                  </span>
                  <h2 className="font-bold">{t(`features.${key}`)}</h2>
                </div>
                <Badge variant="secondary" className="shrink-0 text-gold">
                  {tc("comingSoon")}
                </Badge>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div>
        <Button asChild variant="outline">
          <Link href="/">
            <BackIcon className="me-2 size-4" aria-hidden="true" />
            {tc("backHome")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
