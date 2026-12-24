"use client";

import { useMemo, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* Owner round 7 §12 — STANDARD LATIN EMAIL ONLY. The previous pattern
   accepted ANY non-@/whitespace characters, so a Persian-looking address
   pasted from a Persian keyboard enabled «عضویت». The allow-list below is
   the standard Latin email shape (Arabic-script letters simply cannot
   match), and the server route mirrors it. */
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/**
 * Newsletter form (audit §5):
 *   - LIVE validation while typing: the button sits disabled/dimmed until
 *     the address is valid, then lights up (vivid gold + soft glow).
 *   - Loading state while submitting; the ref guard blocks double submits
 *     from rapid clicks (in addition to the disabled button).
 *   - REAL backend contract: POST /api/newsletter performs server-side
 *     validation and rate limiting. Until a storage provider is wired it
 *     answers 501 NEWSLETTER_NOT_CONFIGURED — the UI surfaces that real
 *     failure instead of the old fake success (documented in the route).
 */
export function NewsletterForm() {
  const t = useTranslations("footer");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [invalid, setInvalid] = useState(false);
  // Owner round §2 — the error becomes visible UNDER the field after the
  // first blur (a pristine untouched field never yells), then clears live.
  const [touched, setTouched] = useState(false);
  const submittedRef = useRef(false);

  const isValid = useMemo(() => EMAIL_PATTERN.test(email.trim()), [email]);
  const showError = touched && !isValid && email.trim().length > 0;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittedRef.current) return;
    if (!isValid) {
      setInvalid(true);
      toast.error(t("newsletterInvalid"));
      return;
    }
    submittedRef.current = true;
    setSubmitting(true);
    setInvalid(false);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (res.ok && json?.ok) {
        // Real success branch — ready for the moment a provider is wired.
        setEmail("");
        toast.success(t("newsletterSuccess"));
      } else {
        // Real failure from the API (not configured / rate limited).
        toast.error(
          json?.error === "NEWSLETTER_RATE_LIMITED"
            ? t("newsletterRateLimited")
            : t("newsletterUnavailable")
        );
      }
    } catch {
      // Network-level failure — also shown honestly.
      toast.error(t("newsletterUnavailable"));
    } finally {
      setSubmitting(false);
      submittedRef.current = false;
    }
  }

  return (
    // Owner round §2 — column layout so the inline error sits DIRECTLY
    // under the field (visible, not sr-only), while the row keeps its
    // input + button pairing.
    <div className="w-full max-w-md">
      <form
        onSubmit={onSubmit}
        className="flex w-full items-stretch gap-2"
        noValidate
      >
      <label htmlFor="newsletter-email" className="sr-only">
        {t("newsletterPlaceholder")}
      </label>
      <Input
        id="newsletter-email"
        type="email"
        dir="ltr"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          // Clear the invalid flag as soon as the address becomes valid.
          if (invalid && EMAIL_PATTERN.test(event.target.value.trim())) {
            setInvalid(false);
          }
        }}
        onBlur={(event) => {
          setTouched(true);
          // Flush validation immediately on blur — no debounce tail.
          setInvalid(!EMAIL_PATTERN.test(event.target.value.trim()));
        }}
        aria-invalid={invalid || undefined}
        aria-describedby={showError ? "newsletter-email-error" : undefined}
        placeholder={t("newsletterPlaceholder")}
        className={cn(
          // §7A/§7B: refined input on the always-dark newsletter strip —
          // clean translucent surface with a subtle rim (no muddy gray),
          // readable placeholder/value in both themes (the footer re-scopes
          // the text tokens via .on-dark-surface), gold focus state.
          "h-11 flex-1 rounded-xl border border-white/20 bg-white/[0.07] text-foreground",
          "placeholder:text-white/45",
          "transition-[border-color,background-color,box-shadow] duration-200",
          "hover:border-white/30 hover:bg-white/[0.1]",
          "focus-visible:border-gold/70 focus-visible:bg-white/[0.12] focus-visible:ring-[3px] focus-visible:ring-gold/25",
          invalid &&
            "border-destructive/70 focus-visible:border-destructive/70 focus-visible:ring-destructive/30"
        )}
        autoComplete="email"
      />
      <Button
        type="submit"
        variant="gold"
        // Disabled + dimmed until the address is valid (§5.2); vivid gold
        // with a soft glow the moment it becomes valid (§5.4/§5.5).
        disabled={!isValid || submitting}
        aria-disabled={!isValid || submitting}
        className={cn(
          "h-11 px-5 transition-[background-color,box-shadow,opacity] duration-200",
          isValid && !submitting
            // Vivid = FULL gold: cancel the mobile glass tint override so the
            // ready CTA reads vivid, not translucent (owner parity policy).
            ? "bg-gold! shadow-gold hover:shadow-gold-lg"
            : "opacity-50 shadow-none"
        )}
      >
        {submitting ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="size-4" aria-hidden="true" />
        )}
        {t("newsletterButton")}
      </Button>
      </form>
      {showError ? (
        <p
          id="newsletter-email-error"
          role="alert"
          className="mt-1.5 text-xs font-semibold text-destructive"
        >
          {t("newsletterInvalid")}
        </p>
      ) : null}
    </div>
  );
}
