"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Smartphone,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormInput,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { detectIdentifier, maskPhone } from "@/lib/auth/phone";
import { hasAdminRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

/**
 * Patient login — single identifier (email or mobile) with password or
 * OTP. Email logins communicate the OTP destination as a masked mobile
 * (e.g. 091*****256) per the Banafsheh.Identity product spec.
 */

type Identity = {
  kind: "email" | "phone";
  hasPassword: boolean;
  maskedPhone?: string;
};

type Step = "identifier" | "password" | "otp";

interface AuthResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function postJson<T>(
  path: string,
  body: unknown
): Promise<AuthResponse<T>> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as AuthResponse<T>;
  } catch {
    return { ok: false, error: "NETWORK" };
  }
}

export function LoginForm() {
  const t = useTranslations("auth");
  const ve = useTranslations("auth.errors");
  const locale = useLocale();
  const router = useRouter();
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [step, setStep] = useState<Step>("identifier");
  // Where the user came from when entering the OTP step, so the back
  // control returns to THAT step (identifier or password) without wiping
  // the typed identifier or the resolved identity (audit fix 6).
  const [otpFrom, setOtpFrom] = useState<Step>("identifier");
  const [identifier, setIdentifier] = useState("");
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpInfo, setOtpInfo] = useState<{
    devCode?: string;
    expiresInSec?: number;
  } | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          identifier: z
            .string()
            .trim()
            .min(1, ve("AUTH_IDENTIFIER_REQUIRED"))
            .refine((value) => detectIdentifier(value) !== "invalid", {
              message: ve("AUTH_INVALID_IDENTIFIER"),
            }),
          password: z.string(),
        })
        .superRefine((value, ctx) => {
          if (step !== "password") return;
          const password = value.password;
          if (password.length < 8) {
            ctx.addIssue({
              code: "custom",
              path: ["password"],
              message: ve("AUTH_PASSWORD_TOO_SHORT"),
            });
          }
          if (password.length > 72) {
            ctx.addIssue({
              code: "custom",
              path: ["password"],
              message: ve("AUTH_PASSWORD_TOO_LONG"),
            });
          }
        }),
    [step, ve]
  );

  const form = useForm<{ identifier: string; password: string }>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: "", password: "" },
    // Owner round §2 — validate on blur AND on change (mode "all"), so the
    // inline error under each field lives while typing, not only at submit.
    mode: "all",
  });
  // Owner round §1/§2 — the primary action of each step follows the shared
  // dim-until-valid policy (dimmed until the step's fields are valid, vivid
  // gold the moment they are).
  const formIsValid = form.formState.isValid;

  const maskedDisplay =
    identity?.kind === "email"
      ? (identity.maskedPhone ?? "")
      : maskPhone(identifier);

  /** Concise toast alert for API-level errors (inline note stays as well). */
  const alertServerError = (code?: string) => {
    const key = code ?? "AUTH_SERVER_ERROR";
    let text: string;
    try {
      text = t(`errors.${key}`);
    } catch {
      text = t("errors.AUTH_SERVER_ERROR");
    }
    toast.error(text);
  };

  // -- OTP lifecycle ------------------------------------------------------

  const sendOtp = async () => {
    setSubmitting(true);
    setServerError(null);
    const res = await postJson<{ devCode?: string; expiresInSec?: number }>(
      "/api/auth/otp/send",
      { identifier, purpose: "login" }
    );
    setSubmitting(false);

    if (!res.ok) {
      setServerError(res.error ?? "AUTH_SERVER_ERROR");
      alertServerError(res.error);
      return;
    }
    setOtpInfo(res.data ?? null);
    setOtpCode("");
    setResendIn(60);
  };

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const enterOtpStep = async () => {
    setStep("otp");
    await sendOtp();
  };

  const verifyOtp = async (code: string) => {
    if (code.length !== 6 || submitting) return;
    setSubmitting(true);
    setServerError(null);
    const res = await postJson<{ user: { fullName: string; roles?: string[] } }>(
      "/api/auth/otp/verify",
      { identifier, code, purpose: "login" }
    );
    setSubmitting(false);

    if (!res.ok) {
      setServerError(res.error ?? "AUTH_SERVER_ERROR");
      alertServerError(res.error);
      setOtpCode("");
      return;
    }
    toast.success(t("login.success", { name: res.data?.user.fullName ?? "" }));
    // Fix 7: role-aware landing — administrators open the admin panel,
    // patients the panel dashboard ("/dashboard" is the patient home).
    router.push(hasAdminRole(res.data?.user.roles) ? "/admin" : "/dashboard");
  };

  // -- Steps --------------------------------------------------------------

  const onIdentify = form.handleSubmit(async ({ identifier: value }) => {
    setSubmitting(true);
    setServerError(null);
    setIdentifier(value);
    const res = await postJson<Identity>("/api/auth/identify", {
      identifier: value,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setServerError(res.error ?? "AUTH_SERVER_ERROR");
      alertServerError(res.error);
      return;
    }
    setIdentity(res.data);
    if (res.data.hasPassword) {
      setStep("password");
    } else {
      setOtpFrom("identifier");
      await enterOtpStep();
    }
  });

  const onPassword = form.handleSubmit(
    async ({ identifier: value, password }) => {
      setSubmitting(true);
      setServerError(null);
      const res = await postJson<{ user: { fullName: string; roles?: string[] } }>(
        "/api/auth/login",
        { identifier: value, password }
      );
      setSubmitting(false);

      if (!res.ok) {
        setServerError(res.error ?? "AUTH_SERVER_ERROR");
        alertServerError(res.error);
        return;
      }
      toast.success(
        t("login.success", { name: res.data?.user.fullName ?? "" })
      );
      // Fix 7: role-aware landing (see verifyOtp).
      router.push(hasAdminRole(res.data?.user.roles) ? "/admin" : "/dashboard");
    }
  );

  const errorMessage = serverError ? t(`errors.${serverError}`) : null;

  return (
    // Light-mode contrast (audit §7A): a solid-but-glass surface with a
    // full-strength border and the deeper card shadow so the card reads as
    // a distinct elevated plane in BOTH themes (white-on-white was washing
    // out; the token-driven border/shadow scale with each theme).
    <div className="rounded-card border border-border bg-card/80 p-6 shadow-card backdrop-blur-md sm:p-8">
      {step === "identifier" && (
        <>
          <StepHeader
            title={t("login.title")}
            subtitle={t("login.subtitle")}
          />
          <Form {...form}>
            <form onSubmit={onIdentify} className="mt-6 space-y-5" noValidate>
              <FormField
                control={form.control}
                name="identifier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("login.identifierLabel")}</FormLabel>
                    <FormControl>
                      {/* §8 single clean LTR field: the wrapper carries
                          dir="ltr" so EVERY logical class resolves against
                          the same direction — leading icon at the physical
                          left (start-0/ps-3) and the input's ps-10 left
                          padding guard the same edge. Without it the RTL
                          wrapper parked the icon at the right edge while
                          LTR text ran into it (owner: glyph collision on
                          0912…/name@example values). */}
                      <div className="relative" dir="ltr">
                        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                          {detectIsEmail(field.value) ? (
                            <Mail className="size-4" aria-hidden="true" />
                          ) : (
                            <Smartphone className="size-4" aria-hidden="true" />
                          )}
                        </span>
                        {/* Owner round §2 — FormInput pins id/aria-invalid/
                            aria-describedby on the input itself (a Radix Slot
                            inside the dir wrapper would decorate the div). */}
                        <FormInput
                          {...field}
                          dir="ltr"
                          className="ps-10 pe-3 text-start"
                          placeholder={t("login.identifierPlaceholder")}
                          autoComplete="username"
                          // Dynamic keyboard (audit §7B): the clinic's users
                          // are phone-first, so a numeric/tel pad opens by
                          // default and switches to the email pad as soon as
                          // the value contains letters or "@" — direction
                          // stays LTR with start-aligned text in both cases.
                          inputMode={
                            detectIsEmail(field.value) ||
                            /[a-zA-Z@._-]/.test(field.value)
                              ? "email"
                              : "tel"
                          }
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {errorMessage && <ErrorNote message={errorMessage} />}

              <Button
                type="submit"
                className={cn(
                  "w-full font-bold hover:-translate-y-0.5",
                  formIsValid && !submitting
                    ? "shadow-gold"
                    : "opacity-50 shadow-none"
                )}
                disabled={submitting || !formIsValid}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    {t("login.continue")}
                    <ForwardIcon className="ms-2 size-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          </Form>
        </>
      )}

      {step === "password" && (
        <>
          <StepHeader
            title={t("login.title")}
            // The identifier may be an email or a phone — always LTR inside
            // the RTL/AR sentence (audit §7B bidi hygiene). The translation
            // wraps the placeholder in a <ltr> rich-text tag; the handler
            // below isolates it in <bdi dir="ltr">. Passing a plain string
            // (NOT a function) for {identifier} is what keeps ICU from
            // emitting a function as a React child ("Functions are not
            // valid as a React child").
            subtitle={t.rich("login.identifiedAs", {
              identifier,
              ltr: (chunks) => (
                <bdi
                  dir="ltr"
                  className="inline-block font-bold text-foreground"
                >
                  {chunks}
                </bdi>
              ),
            })}
            onBack={() => {
              setStep("identifier");
              setIdentity(null);
              setServerError(null);
            }}
            backLabel={t("login.changeIdentifier")}
            backIcon={BackIcon}
          />
          <Form {...form}>
            <form
              onSubmit={onPassword}
              className="mt-6 space-y-5"
              noValidate
            >
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("login.passwordLabel")}</FormLabel>
                    <FormControl>
                      {/* §9 eye reserve: dir="ltr" wrapper keeps the
                          end-0 eye button and the input's pe-10 reserve on
                          the SAME (physical right) edge — in RTL pages the
                          button used to land on the left, on top of the
                          characters. pe-10 reserves the icon column; the
                          button never overlays glyphs. */}
                      <div className="relative" dir="ltr">
                        <FormInput
                          {...field}
                          dir="ltr"
                          className="pe-10 text-start"
                          type={showPassword ? "text" : "password"}
                          placeholder={t("login.passwordPlaceholder")}
                          autoComplete="current-password"
                        />
                        {/* Owner round §9 — eye INSIDE the input chrome:
                            h-7 w-9 box + [data-mgb-field] hit-slop (≥44px
                            touch area) instead of data-mgb-compact, whose
                            40×40 mobile min-size spilled the pill out of
                            the h-9 field. */}
                        <button
                          type="button"
                          data-mgb-field=""
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute inset-y-0 end-0 m-1 flex h-7 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-gold"
                          aria-label={
                            showPassword
                              ? t("login.hidePassword")
                              : t("login.showPassword")
                          }
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {errorMessage && <ErrorNote message={errorMessage} />}

              <Button
                type="submit"
                className={cn(
                  "w-full font-bold hover:-translate-y-0.5",
                  formIsValid && !submitting
                    ? "shadow-gold"
                    : "opacity-50 shadow-none"
                )}
                disabled={submitting || !formIsValid}
              >
                {submitting ? (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <KeyRound className="me-2 size-4" aria-hidden="true" />
                )}
                {t("login.loginWithPassword")}
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full font-semibold"
                onClick={() => {
                  setOtpFrom("password");
                  void enterOtpStep();
                }}
                disabled={submitting}
              >
                {t("login.loginWithOtp")}
              </Button>
            </form>
          </Form>
        </>
      )}

      {step === "otp" && (
        <>
          <StepHeader
            title={t("login.otpTitle")}
            // Masked phones contain bidi-neutral asterisks; without an LTR
            // isolation the digits/asterisks can visually reorder inside the
            // Persian/Arabic sentence (audit §7B). Same rich-tag pattern as
            // the identifier step: plain value + <ltr> handler.
            subtitle={t.rich("login.otpHint", {
              phone: maskedDisplay,
              ltr: (chunks) => (
                <bdi
                  dir="ltr"
                  className="inline-block font-bold text-foreground"
                >
                  {chunks}
                </bdi>
              ),
            })}
            // Fix 6: back returns to the PREVIOUS step (identifier or
            // password) with the number and identity intact — only the
            // OTP artefacts (code, dev-code banner, server error) clear.
            onBack={() => {
              setStep(otpFrom);
              setOtpCode("");
              setOtpInfo(null);
              setServerError(null);
            }}
            backLabel={t("login.editPhoneNumber")}
            backIcon={BackIcon}
          />

          {otpInfo?.devCode && (
            <Alert className="mt-5 border-gold/40 bg-gold/5 text-foreground">
              <KeyRound className="size-4 text-gold" aria-hidden="true" />
              <AlertTitle className="text-sm font-bold">
                {t("common.devCodeTitle")}
              </AlertTitle>
              <AlertDescription className="text-sm">
                <span
                  dir="ltr"
                  className="font-black tracking-widest text-gold"
                >
                  {otpInfo.devCode}
                </span>
                <span className="ms-2 text-muted-foreground">
                  {t("common.devCodeNote")}
                </span>
              </AlertDescription>
            </Alert>
          )}

          <div className="mt-6 space-y-5">
            <div className="flex flex-col items-center gap-3">
              <InputOTP
                maxLength={6}
                value={otpCode}
                onChange={(value) => {
                  setOtpCode(value);
                  if (value.length === 6) void verifyOtp(value);
                }}
                disabled={submitting}
              >
                <InputOTPGroup>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <InputOTPSlot key={i} index={i} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
              <p className="text-xs text-muted-foreground">
                {t("login.otpAutoHint")}
              </p>
            </div>

            {errorMessage && <ErrorNote message={errorMessage} />}

            <Button
              type="button"
              className={cn(
                "w-full font-bold hover:-translate-y-0.5",
                otpCode.length === 6 && !submitting
                  ? "shadow-gold"
                  : "opacity-50 shadow-none"
              )}
              onClick={() => void verifyOtp(otpCode)}
              disabled={submitting || otpCode.length !== 6}
            >
              {submitting ? (
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                t("login.verify")
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="w-full text-sm font-semibold"
              onClick={() => void sendOtp()}
              disabled={submitting || resendIn > 0}
            >
              {resendIn > 0
                ? t("login.resendIn", { seconds: resendIn })
                : t("login.resendCode")}
            </Button>
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("login.noAccount")}{" "}
        <Link
          href="/register"
          className="font-bold text-gold underline-offset-4 hover:underline"
        >
          {t("login.goToRegister")}
        </Link>
      </p>
    </div>
  );
}

function detectIsEmail(value: string): boolean {
  return value.includes("@");
}

function StepHeader({
  title,
  subtitle,
  onBack,
  backLabel,
  backIcon: Icon,
}: {
  title: string;
  subtitle: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
  backIcon?: typeof ArrowLeft;
}) {
  return (
    <div>
      {onBack && backLabel && Icon && (
        <button
          type="button"
          onClick={onBack}
          // Fix 10 — «ویرایش اطلاعات» fit: a real glass chip aligned with
          // the step header — min-h-11 (44px touch target), px-4 padding,
          // hairline border + frost — instead of the cramped text-only
          // control that was poorly sized on mobile.
          data-mgb-compact=""
          className="mb-3 -ms-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-4 text-sm font-semibold text-muted-foreground backdrop-blur-sm transition-colors duration-200 hover:border-gold/50 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.98]"
        >
          <Icon className="size-4" aria-hidden="true" />
          {backLabel}
        </button>
      )}
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
        {title}
      </h1>
      <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">
        {subtitle}
      </p>
    </div>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className={cn(
        "rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
      )}
    >
      {message}
    </p>
  );
}
