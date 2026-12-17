"use client";

import { useState } from "react";
import { Bell, Mail, Moon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Switch as GlassSwitch } from "glisse";
import { Card, CardContent } from "@/components/ui/card";
import { PanelPageHeader } from "@/components/panel/panel-ui";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";

function SettingsRow({
  icon: Icon,
  title,
  hint,
  checked,
  onCheckedChange,
}: {
  icon: typeof Bell;
  title: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/40 p-4 sm:p-5">
      <div className="flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold/10 ring-1 ring-gold/30">
          <Icon className="size-5 text-gold" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="font-bold">{title}</p>
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            {hint}
          </p>
        </div>
      </div>
      <GlassSwitch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={title}
        className="[--lg-on:#d4a24a] dark:[--lg-on:#e0b45a]"
      />
    </div>
  );
}

export function SettingsView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const action = usePanelAction();
  const { theme, setTheme } = useTheme();
  /* Optimistic overrides cleared once the server confirms. */
  const [override, setOverride] = useState<{
    smsReminder?: boolean;
    emailNotices?: boolean;
  }>({});

  const smsReminder = override.smsReminder ?? data.settings.smsReminder;
  const emailNotices = override.emailNotices ?? data.settings.emailNotices;

  const update = (
    key: "smsReminder" | "emailNotices",
    value: boolean
  ) => {
    setOverride((prev) => ({ ...prev, [key]: value }));
    action.mutate(
      { type: "settings.update", [key]: value },
      {
        onSuccess: () => {
          setOverride((prev) => ({ ...prev, [key]: undefined }));
          toast.success(t("settings.savedToast"));
        },
        onError: () => {
          setOverride((prev) => ({ ...prev, [key]: undefined }));
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
      />

      <Card className="border-border/60 bg-card/70 shadow-card">
        <CardContent className="space-y-4 p-6">
          <SettingsRow
            icon={Bell}
            title={t("settings.sms")}
            hint={t("settings.smsHint")}
            checked={smsReminder}
            onCheckedChange={(value) => update("smsReminder", value)}
          />
          <SettingsRow
            icon={Mail}
            title={t("settings.email")}
            hint={t("settings.emailHint")}
            checked={emailNotices}
            onCheckedChange={(value) => update("emailNotices", value)}
          />
          <SettingsRow
            icon={Moon}
            title={t("settings.dark")}
            hint={t("settings.darkHint")}
            checked={theme === "dark"}
            onCheckedChange={(value) => setTheme(value ? "dark" : "light")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
