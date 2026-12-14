"use client";

import { useState } from "react";
import { Gift, Loader2, Pencil, Save, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PanelPageHeader } from "@/components/panel/panel-ui";
import type { PanelOverview } from "@/lib/panel-types";
import { usePanelAction } from "@/lib/panel-api";
import { panelNumber, panelPhone } from "@/lib/utils/panel-format";

type ProfileForm = {
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  birthDate: string;
};

function profileFrom(profile: PanelOverview["profile"]): ProfileForm {
  return {
    fullName: profile.fullName,
    phone: profile.phone,
    email: profile.email,
    nationalId: profile.nationalId,
    birthDate: profile.birthDate,
  };
}

const fieldKeys: (keyof ProfileForm)[] = [
  "fullName",
  "phone",
  "email",
  "nationalId",
  "birthDate",
];

/** Backend error contract (api/panel profile.update) → localized message (relative to the "panel" namespace). */
function profileErrorToKey(error: string): string | null {
  switch (error) {
    case "PROFILE_INVALID_EMAIL":
      return "profile.invalidEmail";
    case "PROFILE_EMAIL_TAKEN":
      return "profile.emailTaken";
    case "PROFILE_PHONE_TAKEN":
      return "profile.phoneTaken";
    default:
      return null;
  }
}

export function ProfileView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(profileFrom(data.profile));
  const action = usePanelAction();
  const saving = action.isPending;

  const startEditing = () => {
    setForm(profileFrom(data.profile));
    setEditing(true);
  };

  const cancelEditing = () => {
    setForm(profileFrom(data.profile));
    setEditing(false);
  };

  const save = () => {
    // REAL persistence: PUT via /api/panel -> Orchard PUT /api/auth/me
    // (PatientProfileRecord). The success toast fires ONLY after the
    // backend confirms; the invalidated query refetches the stored values
    // so they survive a refresh.
    action.mutate(
      { type: "profile.update", fullName: form.fullName, email: form.email },
      {
        onSuccess: () => {
          setEditing(false);
          toast.success(t("profile.savedToast"));
        },
        onError: (error: Error) => {
          const key = profileErrorToKey(error.message);
          toast.error(key ? t(key) : t("profile.saveFailed"));
        },
      }
    );
  };

  const initial = data.profile.fullName.trim()[0];

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("profile.title")}
        subtitle={t("profile.subtitle")}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Identity + loyalty */}
        <Card className="relative overflow-hidden border-border/60 bg-card/70 shadow-card">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 end-6 h-36 w-36 rounded-full bg-gold/10 blur-3xl"
          />
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            <span
              aria-hidden="true"
              className="flex size-20 items-center justify-center rounded-full bg-linear-to-br from-gold to-gold-soft text-3xl font-black text-primary-dark ring-4 ring-gold/30"
            >
              {initial}
            </span>
            <div>
              <p className="text-lg font-black">{data.profile.fullName}</p>
              <p dir="ltr" className="mt-1 text-sm text-muted-foreground">
                {panelPhone(data.profile.phone, locale)}
              </p>
            </div>
            <div className="w-full rounded-2xl border border-gold/30 bg-gold/5 p-4 ring-1 ring-gold/25">
              <p className="flex items-center justify-center gap-2 text-sm font-bold text-gold">
                <Gift className="size-4" aria-hidden="true" />
                {t("profile.loyalty")}
              </p>
              <p className="mt-1.5 text-3xl font-black text-gold">
                {t("profile.pointsValue", {
                  n: panelNumber(data.profile.loyaltyPoints, locale),
                })}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {t("profile.loyaltyHint")}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Details form */}
        <Card className="border-border/60 bg-card/70 shadow-card lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2.5 text-lg font-black">
              <UserRound className="size-5 text-gold" aria-hidden="true" />
              {t("profile.title")}
            </CardTitle>
            {!editing ? (
              <Button
                variant="outline"
                size="sm"
                onClick={startEditing}
              >
                <Pencil className="me-2 size-4" aria-hidden="true" />
                {t("profile.edit")}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-5 p-6 pt-0">
            <div className="grid gap-4 sm:grid-cols-2">
              {fieldKeys.map((key) => {
                // Only fullName + email are persisted by the Orchard profile
                // API; phone (needs SMS re-verification through the clinic),
                // nationalId and birthDate are clinic-managed and stay
                // read-only instead of pretending to save.
                const readOnly = key !== "fullName" && key !== "email";
                return (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={`profile-${key}`}>
                      {t(`profile.fields.${key}`)}
                    </Label>
                    <Input
                      id={`profile-${key}`}
                      value={form[key]}
                      disabled={!editing || readOnly || saving}
                      dir={key === "fullName" ? undefined : "ltr"}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="bg-background/60"
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("profile.readonlyHint")}
            </p>
            {editing && (
              <div className="flex flex-wrap justify-end gap-2.5">
                <Button variant="ghost" onClick={cancelEditing} disabled={saving}>
                  {tc("cancel")}
                </Button>
                <Button
                  variant="gold"
                  onClick={save}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="me-2 size-4" aria-hidden="true" />
                  )}
                  {saving ? t("profile.saving") : t("profile.save")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
