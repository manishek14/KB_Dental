"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/**
 * Owner round §2C — the panel change-password card (settings view).
 * Talks to POST /api/auth/change-password, which forwards to the Orchard
 * Banafsheh.Identity endpoint with the signed-in user's JWT. On success the
 * backend has ALREADY revoked every refresh token of the account, so the
 * client signs out (cookies were cleared server-side) and lands on /login.
 * Works for the admin, the two doctor accounts and every patient account —
 * the credential is never static.
 */

type ChangeState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "error"; code: string };

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  ariaInvalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  ariaInvalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="relative" dir="ltr">
        <Input
          dir="ltr"
          className="pe-10 text-start"
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-invalid={ariaInvalid}
        />
        {/* Owner round §9 — the eye sits INSIDE the input chrome: explicit
            h-7 w-9 box inside the h-9 field (m-1 inset), and the ≥44px
            touch target rides the [data-mgb-field] ::before hit slop — the
            old m-1 + inset-y-0 sizing let the mobile glass safety-net
            (44px min-height for unmarked buttons) push the pill OUT of the
            rounded input. dir="ltr" keeps the eye on the same physical
            edge as the password dots. */}
        <button
          type="button"
          data-mgb-field=""
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 end-0 m-1 flex h-7 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-gold"
          aria-label={label}
        >
          {show ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </label>
  );
}

export function ChangePasswordCard() {
  const t = useTranslations("panel");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<ChangeState>({ kind: "idle" });

  const busy = state.kind === "pending";
  const mismatch =
    confirm.length > 0 && next.length > 0 && confirm !== next;
  const canSubmit =
    !busy &&
    !mismatch &&
    current.length > 0 &&
    next.length >= 8 &&
    confirm.length > 0;

  const errorMessage = (() => {
    if (state.kind !== "error") return null;
    const code = state.code;
    // Wrong-current gets its own message; the rest reuse the shared
    // auth error copy (weak password, backend unavailable, ...).
    if (code === "AUTH_WRONG_CURRENT_PASSWORD") {
      return t("settings.password.errors.wrongCurrent");
    }
    const shared = tAuth.raw(`errors.${code}`);
    return typeof shared === "string" && shared
      ? shared
      : t("settings.password.errors.fallback");
  })();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setState({ kind: "pending" });
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: current,
          newPassword: next,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (res.ok && data?.ok) {
        toast.success(t("settings.password.successToast"));
        // Every session of this account was revoked upstream; land on the
        // login screen. A full reload guarantees no stale client caches.
        router.push(`/${locale}/login`);
        router.refresh();
        return;
      }

      setState({
        kind: "error",
        code: data?.error ?? "AUTH_SERVER_ERROR",
      });
    } catch {
      setState({ kind: "error", code: "AUTH_BACKEND_UNAVAILABLE" });
    }
  };

  return (
    <Card className="border-border/60 bg-card/70 shadow-card">
      <CardHeader className="p-4 pb-0 sm:p-6 sm:pb-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4 text-gold" aria-hidden="true" />
          {t("settings.password.title")}
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          {t("settings.password.subtitle")}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 sm:p-6">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <PasswordField
            label={t("settings.password.current")}
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            ariaInvalid={
              state.kind === "error" &&
              state.code === "AUTH_WRONG_CURRENT_PASSWORD"
            }
          />
          <PasswordField
            label={t("settings.password.new")}
            value={next}
            onChange={setNext}
            autoComplete="new-password"
          />
          <PasswordField
            label={t("settings.password.confirm")}
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            ariaInvalid={mismatch}
          />
          {mismatch ? (
            <p className="text-xs text-destructive">
              {t("settings.password.mismatch")}
            </p>
          ) : null}
          {errorMessage ? (
            <p className="text-xs text-destructive" role="alert">
              {errorMessage}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {t("settings.password.hint")}
          </p>
          <Button
            type="submit"
            disabled={!canSubmit}
            className="w-full sm:w-auto"
          >
            {busy ? (
              <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {busy
              ? t("settings.password.submitting")
              : t("settings.password.submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
