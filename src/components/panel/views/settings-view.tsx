"use client";

import { useEffect, useState } from "react";
import { Bell, Mail, Moon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { IosSwitch } from "@/components/ui/ios-switch";
import { PanelPageHeader } from "@/components/panel/panel-ui";
import { ChangePasswordCard } from "@/components/panel/change-password-form";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";

type SettingsKey = "smsReminder" | "emailNotices";

function SettingsRow({
  icon: Icon,
  title,
  hint,
  checked,
  pending,
  onCheckedChange,
}: {
  icon: typeof Bell;
  title: string;
  hint: string;
  checked: boolean;
  pending?: boolean;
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
      {/* iOS-size switch (51×31 / 27 thumb) — same component mobile + desktop. */}
      <IosSwitch
        checked={checked}
        pending={pending}
        onCheckedChange={onCheckedChange}
        ariaLabel={title}
      />
    </div>
  );
}

export function SettingsView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const action = usePanelAction();
  const { theme, setTheme } = useTheme();

  /*
   * Fix 5 — no double toggle jump:
   * one onCheckedChange per interaction, one optimistic override per key.
   * The override is cleared ONLY when the refetched server data agrees with
   * it (reconcile below) — clearing it on mutate-success while the
   * panel-overview refetch is still in flight used to flash the stale cached
   * value back for a frame (the reported "click flips twice").
   * Failure rolls back to the server-known value. Duplicate events while a
   * commit is pending are ignored (pending guard in IosSwitch + here).
   */
  const [override, setOverride] = useState<
    Partial<Record<SettingsKey, boolean>>
  >({});
  const [pending, setPending] = useState<Partial<Record<SettingsKey, boolean>>>(
    {},
  );

  const serverValue = (key: SettingsKey) => data.settings[key];
  const value = (key: SettingsKey) => override[key] ?? serverValue(key);

  /* Reconcile: once the refetched data matches the override, drop it (the
     switch then renders straight from server state with no visual change). */
  useEffect(() => {
    // react-hooks/set-state-in-effect: this IS an external-system
    // reconciliation — the override mirror is dropped only when refetched
    // panel-overview data agrees with it (fix 5). The updater returns
    // `prev` when nothing changed, so React bails out and no render
    // cascade occurs; verified by e2e (no double-jump).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOverride((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of ["smsReminder", "emailNotices"] as const) {
        if (
          next[key] !== undefined &&
          next[key] === data.settings[key]
        ) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [data.settings]);

  const update = (key: SettingsKey, next: boolean) => {
    if (pending[key]) return; // ignore duplicate events while pending
    const previous = value(key);
    if (next === previous) return;
    setPending((p) => ({ ...p, [key]: true }));
    setOverride((prev) => ({ ...prev, [key]: next })); // optimistic
    action.mutate(
      { type: "settings.update", [key]: next },
      {
        onSuccess: () => {
          toast.success(t("settings.savedToast"));
          /* Reconcile effect clears the override when the refetch lands. */
        },
        onError: () => {
          setOverride((prev) => ({ ...prev, [key]: previous })); // rollback
          toast.error(t("common.error"));
        },
        onSettled: () => {
          setPending((p) => ({ ...p, [key]: false }));
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
      />

      <Card className="border-border/60 bg-card/70 shadow-card">
        <CardContent className="space-y-4 p-4 sm:p-6">
          <SettingsRow
            icon={Bell}
            title={t("settings.sms")}
            hint={t("settings.smsHint")}
            checked={value("smsReminder")}
            pending={pending.smsReminder}
            onCheckedChange={(next) => update("smsReminder", next)}
          />
          <SettingsRow
            icon={Mail}
            title={t("settings.email")}
            hint={t("settings.emailHint")}
            checked={value("emailNotices")}
            pending={pending.emailNotices}
            onCheckedChange={(next) => update("emailNotices", next)}
          />
          <SettingsRow
            icon={Moon}
            title={t("settings.dark")}
            hint={t("settings.darkHint")}
            checked={theme === "dark"}
            onCheckedChange={(next) => setTheme(next ? "dark" : "light")}
          />
        </CardContent>
      </Card>

      {/* Owner round §2C — every panel account can rotate its own
          credential (admin + both doctors + patients); nothing static. */}
      <ChangePasswordCard />
    </div>
  );
}
