"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function NewsletterForm() {
  const t = useTranslations("footer");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(email.trim())) {
      toast.error(t("newsletterInvalid"));
      return;
    }
    setSubmitting(true);
    // Simulated subscription — a backend endpoint can be wired later.
    window.setTimeout(() => {
      setSubmitting(false);
      setEmail("");
      toast.success(t("newsletterSuccess"));
    }, 800);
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
        onChange={(event) => setEmail(event.target.value)}
        placeholder={t("newsletterPlaceholder")}
        className="h-11 flex-1 border-border/70 bg-background/40 text-foreground"
        autoComplete="email"
      />
      <Button type="submit" variant="gold" disabled={submitting} className="h-11 px-5">
        {submitting ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="size-4" aria-hidden="true" />
        )}
        {t("newsletterButton")}
      </Button>
    </form>
  );
}
