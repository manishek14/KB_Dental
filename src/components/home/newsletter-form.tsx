"use client";

import { useMemo, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const submittedRef = useRef(false);

  const isValid = useMemo(() => EMAIL_PATTERN.test(email.trim()), [email]);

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
    <form
      onSubmit={onSubmit}
      className="flex w-full max-w-md items-stretch gap-2"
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
        onInvalid={() => setInvalid(true)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "newsletter-email-error" : undefined}
        placeholder={t("newsletterPlaceholder")}
        className={cn(
          "h-11 flex-1 border-border/70 bg-background/40 text-foreground transition-[border-color,box-shadow] duration-200",
          invalid && "border-destructive/60 focus-visible:ring-destructive/30"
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
            ? "shadow-gold hover:shadow-gold-lg"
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
      {invalid ? (
        <p
          id="newsletter-email-error"
          role="alert"
          className="sr-only"
        >
          {t("newsletterInvalid")}
        </p>
      ) : null}
    </form>
  );
}
