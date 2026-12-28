"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { ValidatedField } from "@/components/forms/validated-field";
import { validateName, type ValidationLocale } from "@/lib/validations/shared";
import { cn } from "@/lib/utils";

/**
 * Owner round §4 — the tokenized review form rendered on /review/<token>.
 *
 * The token (and the reviewer phone bound inside it) is NEVER edited here:
 * the client only submits { mode:"token", token, patientName, rating,
 * comment } and the server re-verifies the signature, enforces single-use
 * via ReviewTokenUse and re-checks that the bound appointment is still
 * status "completed".
 *
 * Fields use the shared ValidatedField (blur + debounced inline errors,
 * aria wiring) per owner §2. Rating is a 1..5 radiogroup of star buttons
 * (aria-checked) — submit stays dimmed until a rating is picked and both
 * text fields validate.
 */

type SubmitState = "idle" | "submitting";
type Outcome = "form" | "success" | "used" | "invalid";

interface ApiEnvelope {
  ok: boolean;
  error?: string;
}

async function postReview(body: unknown): Promise<ApiEnvelope> {
  try {
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as ApiEnvelope;
  } catch {
    return { ok: false, error: "NETWORK" };
  }
}

export function ReviewForm({ token }: { token: string }) {
  const t = useTranslations("pages.review");
  const locale = useLocale();
  // §2 validators are keyed by the site locales; next-intl returns `string`.
  const validationLocale = locale as ValidationLocale;

  const [patientName, setPatientName] = useState("");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [outcome, setOutcome] = useState<Outcome>("form");
  const [formError, setFormError] = useState<string | null>(null);

  // Localized comment validator (10..1000 chars AFTER trim — the same
  // contract the API enforces; one message per bound so inline feedback
  // teaches the real constraint).
  const validateComment = (value: string): string | null => {
    const trimmed = value.trim();
    if (trimmed.length < 10) return t("commentMin");
    if (trimmed.length > 1000) return t("commentMax");
    return null;
  };

  const nameValid = patientName.trim().length >= 3;
  const commentValid =
    comment.trim().length >= 10 && comment.trim().length <= 1000;
  const canSubmit = nameValid && commentValid && rating >= 1;

  const submit = async () => {
    if (!canSubmit || submitState === "submitting") return;
    setSubmitState("submitting");
    setFormError(null);
    const res = await postReview({
      mode: "token",
      token,
      patientName: patientName.trim(),
      rating,
      comment: comment.trim(),
    });
    setSubmitState("idle");

    if (res.ok) {
      // «نظر شما ثبت شد و پس از تایید نمایش داده می‌شود» — moderation-safe:
      // the review lands "pending" and is shown only after publishing.
      setOutcome("success");
      return;
    }
    if (res.error === "REVIEW_TOKEN_ALREADY_USED") {
      setOutcome("used");
      return;
    }
    if (
      res.error === "REVIEW_NOT_ELIGIBLE" ||
      res.error === "REVIEW_TOKEN_INVALID" ||
      res.error === "REVIEW_TOKEN_EXPIRED"
    ) {
      setOutcome("invalid");
      return;
    }
    if (res.error === "REVIEW_BACKEND_UNAVAILABLE" || res.error === "REVIEW_BACKEND_AUTH") {
      // Owner round §7 — downtime and backend auth failure get their OWN
      // message (different from "no history" and from the generic error):
      // the patient knows it is a temporary clinic-side problem, not a
      // rejected review.
      setFormError(t("errorBackend"));
      toast.error(t("errorBackend"));
      return;
    }
    // Validation / rate / server / network — generic toast, form preserved.
    setFormError(t("errorGeneric"));
    toast.error(t("errorGeneric"));
  };

  if (outcome === "success") {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 py-16">
        <div className="w-full rounded-card border border-border/70 bg-card/80 p-8 text-center shadow-card backdrop-blur-md sm:p-10">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
            <CheckCircle2 className="size-7 text-gold" aria-hidden="true" />
          </span>
          <p
            role="status"
            className="mt-6 text-base font-bold leading-relaxed"
          >
            {t("successPending")}
          </p>
          <Button asChild variant="outline" className="mt-8 font-bold">
            <Link href="/">{t("backHome")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (outcome === "used") {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 py-16">
        <div className="w-full rounded-card border border-border/70 bg-card/80 p-8 text-center shadow-card backdrop-blur-md sm:p-10">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 ring-1 ring-destructive/30">
            <Star className="size-7 text-destructive" aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-xl font-black tracking-tight sm:text-2xl">
            {t("usedToken")}
          </h1>
          <Button asChild variant="outline" className="mt-8 font-bold">
            <Link href="/">{t("backHome")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-card border border-border bg-card/80 p-6 shadow-card backdrop-blur-md sm:p-8">
        <h1 className="text-2xl font-black tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>

        {outcome === "invalid" && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
          >
            {t("invalidToken")}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="mt-6 space-y-5"
          noValidate
        >
          <ValidatedField
            label={t("patientNameLabel")}
            value={patientName}
            onValueChange={setPatientName}
            // Shared §2 validator — min 3 trimmed chars, localized inline.
            validate={(value) => validateName(value, validationLocale)}
            autoComplete="name"
            maxLength={80}
          />

          <div className="flex flex-col gap-2">
            <span id="review-rating-label" className="text-sm font-medium">
              {t("ratingLabel")}
            </span>
            <div
              role="radiogroup"
              aria-labelledby="review-rating-label"
              className="flex items-center gap-1.5"
              dir="ltr"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  aria-label={t("ratingValue", { value })}
                  onClick={() => setRating(value)}
                  className="flex size-10 items-center justify-center rounded-full transition-[transform,background-color] duration-200 ease-smooth hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
                >
                  <Star
                    aria-hidden="true"
                    className={cn(
                      "size-6 transition-colors duration-200",
                      value <= rating
                        ? "fill-gold text-gold"
                        : "text-border hover:text-gold/60"
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          <ValidatedField
            label={t("commentLabel")}
            value={comment}
            onValueChange={setComment}
            validate={validateComment}
            multiline
            rows={5}
            maxLength={1200}
            hint={t("commentHint")}
          />

          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
            >
              {formError}
            </p>
          )}

          <Button
            type="submit"
            className={cn(
              "w-full font-bold hover:-translate-y-0.5",
              canSubmit ? "shadow-gold" : "opacity-50 shadow-none"
            )}
            disabled={!canSubmit || submitState === "submitting"}
          >
            {submitState === "submitting" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              t("submitReview")
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
