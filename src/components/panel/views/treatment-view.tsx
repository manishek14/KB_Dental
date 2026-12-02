"use client";

import { Check, Clock, Sparkles, Stethoscope } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  PanelEmpty,
  PanelPageHeader,
  StatusBadge,
  sessionStatusTone,
} from "@/components/panel/panel-ui";
import type { PanelOverview } from "@/lib/panel-types";
import { cn } from "@/lib/utils";
import {
  panelDateTime,
  panelNumber,
} from "@/lib/utils/panel-format";

export function TreatmentView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const locale = useLocale();

  const planTitle =
    data.sessions[0]?.planTitle ?? t("treatment.title");
  const done = data.sessions.filter((s) => s.status === "done").length;
  const total = data.sessions.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const nextSession = data.sessions.find((s) => s.status === "upcoming");
  const orthoDoctor =
    data.appointments.find((a) => a.service.includes("ارتودنسی"))?.doctor ??
    data.appointments[0]?.doctor;

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("treatment.title")}
        subtitle={t("treatment.subtitle")}
      />

      {/* Plan summary */}
      <Card className="relative overflow-hidden border-border/60 bg-card/70 shadow-card">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 end-10 h-40 w-40 rounded-full bg-gold/10 blur-3xl"
        />
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2.5 text-lg font-black">
            <Sparkles className="size-5 text-gold" aria-hidden="true" />
            {planTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-6 pt-0">
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {t("treatment.progress")}
              </span>
              <span className="font-black text-gold">
                {panelNumber(percent, locale)}%
              </span>
            </div>
            <Progress
              value={percent}
              aria-label={t("treatment.progress")}
              className="mt-2.5 h-2.5 bg-muted [&>div]:bg-linear-to-r [&>div]:from-gold [&>div]:to-gold-soft"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {t("treatment.sessionsDone", {
                done: panelNumber(done, locale),
                total: panelNumber(total, locale),
              })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {orthoDoctor && (
              <Badge
                variant="outline"
                className="gap-1.5 border-gold/40 bg-gold/10 px-3 py-1.5 text-gold"
              >
                <Stethoscope className="size-3.5" aria-hidden="true" />
                {t("treatment.specialist")}: {orthoDoctor}
              </Badge>
            )}
            {nextSession?.startAt && (
              <Badge
                variant="outline"
                className="gap-1.5 border-border/60 bg-accent px-3 py-1.5 text-foreground"
              >
                <Clock className="size-3.5 text-gold" aria-hidden="true" />
                {t("treatment.nextSession")}:{" "}
                {panelDateTime(nextSession.startAt, locale)}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Session timeline */}
      {data.sessions.length ? (
        <ol className="space-y-3">
          {data.sessions.map((session) => {
            const isNext = session.status === "upcoming";
            const isDone = session.status === "done";
            return (
              <li
                key={session.id}
                className={cn(
                  "flex items-start gap-4 rounded-2xl border p-4 transition-[border-color,box-shadow] duration-200 ease-smooth sm:p-5",
                  isNext
                    ? "border-gold/40 bg-gold/5 shadow-gold"
                    : "border-border/60 bg-card/60"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-black",
                    isDone
                      ? "bg-gold text-primary-dark shadow-gold"
                      : isNext
                        ? "bg-gold/10 text-gold ring-2 ring-gold"
                        : "bg-muted text-muted-foreground ring-1 ring-border"
                  )}
                >
                  {isDone ? (
                    <Check className="size-5" />
                  ) : (
                    panelNumber(session.number, locale)
                  )}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-bold">
                    {t("treatment.session", {
                      n: panelNumber(session.number, locale),
                    })}{" "}
                    — {session.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {session.startAt
                      ? panelDateTime(session.startAt, locale)
                      : t(`status.${session.status}`)}
                    {session.note ? ` · ${session.note}` : ""}
                  </p>
                </div>
                <StatusBadge
                  tone={sessionStatusTone[session.status]}
                  withDot={isNext}
                >
                  {t(`status.${session.status}`)}
                </StatusBadge>
              </li>
            );
          })}
        </ol>
      ) : (
        <PanelEmpty text={t("treatment.subtitle")} />
      )}

      <p className="rounded-2xl border border-dashed border-border/70 bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
        {t("treatment.note")}
      </p>
    </div>
  );
}
