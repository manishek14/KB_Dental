"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import {
  filterNationalIdInput,
  isValidIranianNationalId,
} from "@/lib/validations/national-id";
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
import { cn } from "@/lib/utils";

/**
 * Patient registration — two steps per the Banafsheh.Identity spec:
 * 1. Info (mobile required, email optional, password)
 * 2. Mobile OTP verification
 */

type Step = "info" | "verify";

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

const IR_MOBILE_RE = /^(?:\+98|0098|9|0)?9\d{9}$/;

/** Owner round §11 — mint one Diamond.Captcha challenge from the captcha
 *  proxy (ref id + inline base64 PNG rendered by the library in Orchard;
 *  null on any failure). */
async function fetchCaptchaPair(): Promise<{
  refId: string;
  image: string;
} | null> {
  try {
    const res = await fetch("/api/auth/captcha", { cache: "no-store" });
    const data = (await res.json()) as {
      ok: boolean;
      data?: { refId: string; image: string };
    };
    return data.ok && data.data ? data.data : null;
  } catch {
    return null;
  }
}

export function RegisterForm() {
  const t = useTranslations("auth");
  const ve = useTranslations("auth.errors");
  const locale = useLocale();
  const router = useRouter();
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [step, setStep] = useState<Step>("info");
  const [phone, setPhone] = useState("");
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
          fullName: z
            .string()
            .trim()
            .min(3, ve("AUTH_NAME_TOO_SHORT"))
            .max(80, ve("AUTH_NAME_TOO_LONG")),
          phone: z
            .string()
            .trim()
            .refine(
              (value) => IR_MOBILE_RE.test(value.replace(/[\s\-()-]/g, "")),
              { message: ve("AUTH_INVALID_PHONE") }
            ),
          // Owner round 7 §9 — REQUIRED کد ملی: 10 digits (Persian/Arabic
          // digits accepted and normalized), official checksum. The shared
          // helper is the SAME module the register API validates with.
          nationalId: z
            .string()
            .trim()
            .refine((value) => isValidIranianNationalId(value), {
              message: ve("AUTH_INVALID_NATIONAL_ID"),
            }),
          email: z
            .string()
            .trim()
            .refine(
              (value) =>
                value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value),
              { message: ve("AUTH_INVALID_EMAIL") }
            ),
          password: z
            .string()
            .min(8, ve("AUTH_PASSWORD_TOO_SHORT"))
            .max(72, ve("AUTH_PASSWORD_TOO_LONG"))
            // Backend policy (Orchard Identity): uppercase + lowercase + symbol.
            // Validating here keeps the patient ahead of the server 400.
            .regex(/[A-Z]/, ve("AUTH_WEAK_PASSWORD"))
            .regex(/[a-z]/, ve("AUTH_WEAK_PASSWORD"))
            .regex(/[^A-Za-z0-9]/, ve("AUTH_WEAK_PASSWORD")),
          confirmPassword: z.string(),
          // Hotfix §6C — the challenge answer travels with the payload; the
          // REAL validation is server-side (HMAC over the answer + expiry).
          // Here only the shape is checked so the submit is never obviously
          // incomplete.
          captchaAnswer: z
            .string()
            .trim()
            // Owner round §3 — EXACTLY FOUR characters (server mints a 4-char
            // code; the register proxy and the backend both re-check).
            .length(4, ve("AUTH_CAPTCHA_FAILED")),
        })
        .refine((values) => values.password === values.confirmPassword, {
          message: ve("AUTH_PASSWORD_MISMATCH"),
          path: ["confirmPassword"],
        }),
    [ve]
  );

  const form = useForm<{
    fullName: string;
    phone: string;
    nationalId: string;
    email: string;
    password: string;
    confirmPassword: string;
    captchaAnswer: string;
  }>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: "",
      phone: "",
      nationalId: "",
      email: "",
      password: "",
      confirmPassword: "",
      captchaAnswer: "",
    },
    // Owner round §2 — validate on blur AND on change (mode "all").
    mode: "all",
  });
  // Owner round §1/§2 — dim-until-valid primary action.
  const formIsValid = form.formState.isValid;

  // Owner round §11 — Diamond.Captcha challenge (mint → display → refresh).
  // The image is rendered IN-MEMORY by the Diamond.Captcha library in the
  // Orchard backend; the answer is stored server-side (IMemoryCache) bound
  // to the ref id, so NOTHING about the code travels to the browser — the
  // register proxy validates the retyped answer against the ref id.
  const [captcha, setCaptcha] = useState<{
    refId: string;
    image: string;
  } | null>(null);
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    const pair = await fetchCaptchaPair();
    if (pair) {
      setCaptcha(pair);
      form.setValue("captchaAnswer", "", { shouldValidate: false });
    }
    setCaptchaLoading(false);
  }, []);

  // Initial mint (info step) — SILENT: no synchronous setState in the effect
  // body; the challenge lands when the response arrives.
  useEffect(() => {
    if (step !== "info" || captcha) return;
    let cancelled = false;
    void fetchCaptchaPair().then((pair) => {
      if (!cancelled && pair) setCaptcha(pair);
    });
    return () => {
      cancelled = true;
    };
  }, [step, captcha]);

  // Hotfix §6B — the four policy rules render as a VERTICAL list under the
  // password field, and each rule goes gold-green the moment it is met.
  // useWatch (not form.watch): subscription API the React Compiler treats
  // as memoization-safe.
  const passwordValue = useWatch({ control: form.control, name: "password" }) ?? "";
  const passwordRules = [
    { ok: passwordValue.length >= 8, label: t("register.ruleLength") },
    { ok: /[A-Z]/.test(passwordValue), label: t("register.ruleUpper") },
    { ok: /[a-z]/.test(passwordValue), label: t("register.ruleLower") },
    { ok: /[^A-Za-z0-9]/.test(passwordValue), label: t("register.ruleSymbol") },
  ];

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const errorMessage = serverError
    ? t(`errors.${serverError}`)
    : null;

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

  const sendOtp = async () => {
    setSubmitting(true);
    setServerError(null);
    const res = await postJson<{ devCode?: string; expiresInSec?: number }>(
      "/api/auth/otp/send",
      { identifier: phone, purpose: "register" }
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

  const onInfo = form.handleSubmit(async (values) => {
    setSubmitting(true);
    setServerError(null);
    const { fullName, phone: inputPhone, nationalId, email, password, captchaAnswer } = values;
    const res = await postJson<{ devCode?: string; phone: string }>(
      "/api/auth/register",
      {
        fullName,
        phone: inputPhone,
        nationalId,
        email,
        password,
        locale,
        // Owner round §11 — the answer travels with the Diamond.Captcha
        // ref id; the register proxy validates it against the backend
        // (server-side, consumed-on-success) before any account is created.
        captchaRefId: captcha?.refId ?? "",
        captchaAnswer,
      }
    );
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setServerError(res.error ?? "AUTH_SERVER_ERROR");
      alertServerError(res.error);
      // A wrong/expired challenge must never strand the user on a stale
      // pair — mint a fresh one and clear the answer field.
      if (res.error === "AUTH_CAPTCHA_FAILED") {
        void loadCaptcha();
      }
      return;
    }
    setPhone(res.data.phone);
    setOtpInfo({ devCode: res.data.devCode });
    setResendIn(60);
    setStep("verify");
  });

  const verifyOtp = async (code: string) => {
    if (code.length !== 6 || submitting) return;
    setSubmitting(true);
    setServerError(null);
    const res = await postJson<{ user: { fullName: string } }>(
      "/api/auth/otp/verify",
      { identifier: phone, code, purpose: "register" }
    );
    setSubmitting(false);

    if (!res.ok) {
      setServerError(res.error ?? "AUTH_SERVER_ERROR");
      alertServerError(res.error);
      setOtpCode("");
      return;
    }
    toast.success(t("register.success"));
    router.push("/dashboard");
  };

  return (
    <div className="rounded-card border border-border/60 bg-card/70 p-6 shadow-soft backdrop-blur-sm sm:p-8">
      {/* Stepper */}
      <ol className="mb-7 flex items-center gap-3">
        <StepDot
          active={step === "info"}
          done={step === "verify"}
          index={1}
          label={t("register.stepInfo")}
        />
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <StepDot
          active={step === "verify"}
          done={false}
          index={2}
          label={t("register.stepVerify")}
        />
      </ol>

      {step === "info" && (
        <>
          {/* Owner round §4 — the helper sentence
              «ابتدا اطلاعات خود را وارد کنید…» was removed in fa/en/ar;
              the step header renders the title alone. */}
          <StepHeader title={t("register.title")} />
          <Form {...form}>
            <form onSubmit={onInfo} className="mt-6 space-y-5" noValidate>
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("register.fullName")}</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                          <UserRound className="size-4" aria-hidden="true" />
                        </span>
                        <FormInput
                          {...field}
                          className="ps-10"
                          placeholder={t("register.fullNamePlaceholder")}
                          autoComplete="name"
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("register.phone")}
                      <span
                        className="ms-1 text-destructive"
                        aria-hidden="true"
                      >
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      {/* §9 family fix: dir="ltr" wrapper aligns the leading
                          icon edge with the LTR text origin — no glyph
                          collision in RTL pages. */}
                      <div className="relative" dir="ltr">
                        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                          <Smartphone className="size-4" aria-hidden="true" />
                        </span>
                        <FormInput
                          {...field}
                          dir="ltr"
                          className="ps-10 pe-3 text-start"
                          placeholder="0912 345 6789"
                          autoComplete="tel"
                          inputMode="tel"
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="nationalId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("register.nationalId")}
                      <span
                        className="ms-1 text-destructive"
                        aria-hidden="true"
                      >
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      {/* 10-digit code: LTR wrapper keeps the digits read
                          left-to-right inside the RTL page (same treatment
                          as the phone field). */}
                      <div className="relative" dir="ltr">
                        <FormInput
                          {...field}
                          dir="ltr"
                          className="text-start"
                          placeholder="0012345678"
                          autoComplete="off"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          // Owner round §5 — filter WHILE TYPING: FA/AR digits
                          // convert to Latin in place; letters, punctuation
                          // and spaces never enter the field (the API still
                          // re-validates with the same shared helper).
                          onChange={(event) =>
                            field.onChange(
                              filterNationalIdInput(event.target.value)
                            )
                          }
                          maxLength={10}
                        />
                      </div>
                    </FormControl>
                    {/* Owner round (2026-12-29) — the helper sentence
                        («۱۰ رقم، بدون خط تیره؛ اعداد فارسی هم پذیرفته
                        می‌شود.») is REMOVED entirely per the owner: the field
                        renders label → input → validation message only.
                        Inline FormMessage still reports an invalid checksum. */}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("register.email")}{" "}
                      <span className="text-xs font-medium text-muted-foreground">
                        ({t("register.emailOptional")})
                      </span>
                    </FormLabel>
                    <FormControl>
                      {/* §9 family fix: dir="ltr" wrapper (see phone field). */}
                      <div className="relative" dir="ltr">
                        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                          <Mail className="size-4" aria-hidden="true" />
                        </span>
                        <FormInput
                          {...field}
                          dir="ltr"
                          className="ps-10 pe-3 text-start"
                          placeholder="name@example.com"
                          autoComplete="email"
                          inputMode="email"
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Hotfix §6A — one horizontal row on desktop, clean stack on
                  mobile; both cells are structurally identical (label →
                  input → support text → message) so the inputs sit on the
                  same baseline. */}
              <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("register.password")}</FormLabel>
                      <FormControl>
                        {/* §9 eye reserve: dir="ltr" wrapper keeps the end-0
                            eye button and the input's pe-10 reserve on the
                            SAME (physical right) edge — in RTL pages the
                            button used to land on the left, on top of the
                            password dots. */}
                        <div className="relative" dir="ltr">
                          {/* Owner round §12 — with a schema resolver RHF only
                              updates the CHANGED field's error on each
                              change, so fixing one side left a stale
                              mismatch error on the sibling until it was
                              touched (both fields share the same row from
                              hotfix §6A, so the stale message read as “the
                              password field still errors”). Every password
                              change now also revalidates confirmPassword:
                              a matching pair clears errors on both
                              immediately. */}
                          <FormInput
                            {...field}
                            onChange={(e) => {
                              field.onChange(e);
                              void form.trigger("confirmPassword");
                            }}
                            dir="ltr"
                            className="pe-10 text-start"
                            type={showPassword ? "text" : "password"}
                            placeholder="••••••••"
                            autoComplete="new-password"
                          />
                          {/* Owner round §9 — eye INSIDE the input chrome:
                              h-7 w-9 box + [data-mgb-field] hit-slop
                              (≥44px touch area) instead of data-mgb-compact,
                              whose 40×40 mobile min-size spilled the pill
                              out of the h-9 field. */}
                          <button
                            type="button"
                            data-mgb-field=""
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute inset-y-0 end-0 m-1 flex h-7 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-gold"
                            aria-label={
                              showPassword
                                ? t("register.hidePassword")
                                : t("register.showPassword")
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
                      {/* Hotfix §6B — vertical line-per-rule list (owner:
                          «حداقل ۸ نویسه / حرف بزرگ / حرف کوچک / یک نماد»),
                          each rule lighting up as it is satisfied. */}
                      <ul
                        className="space-y-1 pt-0.5"
                        aria-label={t("register.passwordRulesAria")}
                      >
                        {passwordRules.map((rule) => (
                          <li
                            key={rule.label}
                            className={cn(
                              "flex items-center gap-1.5 text-xs font-medium transition-colors duration-200",
                              rule.ok
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-muted-foreground"
                            )}
                          >
                            {rule.ok ? (
                              <Check
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className="size-2.5 shrink-0 fill-current opacity-40"
                                aria-hidden="true"
                              />
                            )}
                            {rule.label}
                          </li>
                        ))}
                      </ul>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("register.confirmPassword")}</FormLabel>
                      <FormControl>
                        {/* §9: confirm gets the same reserved-eye column as
                            the password field (shared visibility toggle),
                            with the identical dir="ltr" wrapper so the icon
                            can never sit on the characters in RTL. */}
                        <div className="relative" dir="ltr">
                          {/* Owner round §12 — sibling revalidation, mirrored
                              from the password field above: a confirm change
                              also revalidates password, so no stale error
                              sticks on either side of the pair. */}
                          <FormInput
                            {...field}
                            onChange={(e) => {
                              field.onChange(e);
                              void form.trigger("password");
                            }}
                            dir="ltr"
                            className="pe-10 text-start"
                            type={showPassword ? "text" : "password"}
                            placeholder="••••••••"
                            autoComplete="new-password"
                          />
                          {/* Owner round §9 — eye INSIDE the input chrome:
                              h-7 w-9 box + [data-mgb-field] hit-slop
                              (≥44px touch area) instead of data-mgb-compact,
                              whose 40×40 mobile min-size spilled the pill
                              out of the h-9 field. */}
                          <button
                            type="button"
                            data-mgb-field=""
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute inset-y-0 end-0 m-1 flex h-7 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-gold"
                            aria-label={
                              showPassword
                                ? t("register.hidePassword")
                                : t("register.showPassword")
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
              </div>

              {/* Owner round §11 — Diamond.Captcha: the challenge is a real
                  rendered IMAGE (library-generated, in-memory, no third-party
                  SaaS), refresh control re-mints, verification is
                  server-side on submit against the ref id. */}
              <FormField
                control={form.control}
                name="captchaAnswer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("register.captchaLabel")}</FormLabel>
                    <FormControl>
                      <div className="flex items-stretch gap-2">
                        {/* Challenge surface — the library-rendered PNG on the
                            same gold-bordered chip; alt text hides the code
                            from screen readers (it must be retyped, not
                            read aloud). */}
                        <div
                          className="flex h-11 min-w-28 select-none items-center justify-center overflow-hidden rounded-input border border-gold/40 bg-gold/10 px-2"
                        >
                          {captchaLoading ? (
                            <Loader2
                              className="size-4 animate-spin text-gold"
                              aria-hidden="true"
                            />
                          ) : captcha ? (
                            <img
                              src={captcha.image}
                              alt={t("register.captchaChallengeAria")}
                              draggable={false}
                              className="max-h-9 select-none object-contain"
                            />
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </div>
                        <div className="relative flex-1" dir="ltr">
                          <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                            <ShieldCheck
                              className="size-4"
                              aria-hidden="true"
                            />
                          </span>
                          <FormInput
                            {...field}
                            dir="ltr"
                            className="ps-10 pe-3 text-start uppercase"
                            placeholder={t("register.captchaPlaceholder")}
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            maxLength={4}
                            inputMode="text"
                          />
                        </div>
                        <button
                          type="button"
                          data-mgb-compact=""
                          onClick={() => void loadCaptcha()}
                          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border/60 bg-card/70 text-muted-foreground backdrop-blur-sm transition-colors duration-200 hover:border-gold/50 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.98]"
                          aria-label={t("register.captchaRefresh")}
                        >
                          <RefreshCw
                            className={cn(
                              "size-4",
                              captchaLoading && "animate-spin"
                            )}
                            aria-hidden="true"
                          />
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
                  <>
                    {t("register.continue")}
                    <ForwardIcon className="ms-2 size-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          </Form>
        </>
      )}

      {step === "verify" && (
        <>
          <StepHeader
            title={t("register.verifyTitle")}
            subtitle={t("register.verifyHint", { phone })}
            onBack={() => {
              setStep("info");
              setServerError(null);
            }}
            backLabel={t("register.editInfo")}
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
              className="w-full font-bold shadow-gold hover:-translate-y-0.5"
              onClick={() => void verifyOtp(otpCode)}
              disabled={submitting || otpCode.length !== 6}
            >
              {submitting ? (
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                t("register.verify")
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
                ? t("register.resendIn", { seconds: resendIn })
                : t("register.resend")}
            </Button>
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("register.haveAccount")}{" "}
        <Link
          href="/login"
          className="font-bold text-gold underline-offset-4 hover:underline"
        >
          {t("register.goToLogin")}
        </Link>
      </p>
    </div>
  );
}

function StepDot({
  active,
  done,
  index,
  label,
}: {
  active: boolean;
  done: boolean;
  index: number;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-full border text-xs font-black transition-colors",
          active || done
            ? "border-gold bg-gold text-primary-foreground"
            : "border-border bg-card text-muted-foreground"
        )}
      >
        {index}
      </span>
      <span
        className={cn(
          "text-xs font-bold",
          active || done ? "text-gold" : "text-muted-foreground"
        )}
      >
        {label}
      </span>
    </li>
  );
}

function StepHeader({
  title,
  subtitle,
  onBack,
  backLabel,
  backIcon: Icon,
}: {
  title: string;
  subtitle?: string;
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
          // Small glass chip via the shared mobile Glass contract.
          data-mgb-compact=""
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-gold"
        >
          <Icon className="size-3.5" aria-hidden="true" />
          {backLabel}
        </button>
      )}
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      ) : null}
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
