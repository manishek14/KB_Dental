import { Compass } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  const t = useTranslations("errors");
  const tc = useTranslations("common");

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md text-center">
        <CardContent className="flex flex-col items-center gap-4 p-8">
          <span className="flex size-16 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
            <Compass className="size-8 text-gold" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-extrabold">{t("notFoundTitle")}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("notFoundDescription")}
          </p>
          <Button asChild className="mt-2">
            <Link href="/">{tc("backHome")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
