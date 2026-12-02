"use client";

import { Clock, MapPin, Phone, Siren } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PanelPageHeader } from "@/components/panel/panel-ui";
import type { PanelOverview } from "@/lib/panel-types";
import { panelPhone } from "@/lib/utils/panel-format";
import { clinicContact } from "@/lib/utils/constants";

function ContactCard({
  icon: Icon,
  tone,
  title,
  hint,
  children,
}: {
  icon: typeof Phone;
  tone: "gold" | "red" | "green";
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  const toneClasses = {
    gold: "bg-gold/10 text-gold ring-gold/30",
    red: "bg-destructive/10 text-destructive ring-destructive/30",
    green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
  } as const;

  return (
    <Card className="relative overflow-hidden border-border/60 bg-card/70 shadow-card transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-gold/40">
      <CardHeader className="flex-row items-center gap-3.5 space-y-0">
        <span
          className={`flex size-12 shrink-0 items-center justify-center rounded-xl ring-1 ${toneClasses[tone]}`}
        >
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <CardTitle className="text-base font-black">{title}</CardTitle>
          {hint && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </p>
          )}
        </div>
      </CardHeader>
      {children && <CardContent className="p-6 pt-0">{children}</CardContent>}
    </Card>
  );
}

export function SupportView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const locale = useLocale();

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    clinicContact.mapsQuery
  )}`;

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("support.title")}
        subtitle={t("support.subtitle")}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <ContactCard
          icon={Phone}
          tone="gold"
          title={t("support.callTitle")}
          hint={t("support.callHint")}
        >
          <Button variant="gold" asChild className="w-full sm:w-auto">
            <a href={`tel:${data.clinic.phone}`}>
              <Phone className="me-2 size-4" aria-hidden="true" />
              <span dir="ltr">{panelPhone(data.clinic.phone, locale)}</span>
            </a>
          </Button>
        </ContactCard>

        <ContactCard
          icon={Siren}
          tone="red"
          title={t("support.emergencyTitle")}
          hint={t("support.emergencyHint")}
        >
          <Button variant="outline" asChild className="w-full sm:w-auto">
            <a href={`tel:${data.clinic.emergencyPhone}`}>
              <Siren className="me-2 size-4 text-destructive" aria-hidden="true" />
              <span dir="ltr">
                {panelPhone(data.clinic.emergencyPhone, locale)}
              </span>
            </a>
          </Button>
        </ContactCard>

        <ContactCard
          icon={Clock}
          tone="green"
          title={t("support.hoursTitle")}
        >
          <p className="text-sm font-bold text-foreground">
            {data.clinic.hours}
          </p>
        </ContactCard>

        <ContactCard
          icon={MapPin}
          tone="gold"
          title={t("support.addressTitle")}
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            {data.clinic.address}
          </p>
          <Button variant="outline" asChild className="mt-3 w-full sm:w-auto">
            <a href={mapsHref} target="_blank" rel="noreferrer">
              <MapPin className="me-2 size-4" aria-hidden="true" />
              {t("support.route")}
            </a>
          </Button>
        </ContactCard>
      </div>
    </div>
  );
}
