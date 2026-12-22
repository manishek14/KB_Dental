"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  EMAIL_PATTERN,
  IR_MOBILE_PATTERN,
  normalizePhoneInput,
} from "@/lib/validations/shared";

type TranslateFn = (key: string) => string;

/**
 * Public contact form — posts to /api/contact and lands in the admin inbox.
 */
export function ContactForm() {
  const t = useTranslations("pages.contact.form");
  const tv = useTranslations("pages.contact.form.validation");

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().min(3, tv("name")),
        // Owner round §2 — one shared pattern source: Iranian mobile
        // normalizes every dial shape onto `09…` before matching, and the
        // optional email must match the same practical RFC-like pattern
        // used everywhere else on the site.
        phone: z
          .string()
          .refine(
            (value) => IR_MOBILE_PATTERN.test(normalizePhoneInput(value)),
            tv("phone")
          ),
        email: z
          .string()
          .max(120)
          .refine((value) => value === "" || EMAIL_PATTERN.test(value.trim()), {
            message: tv("emailInvalid"),
          })
          .optional(),
        subject: z.string().min(3, tv("subject")),
        message: z.string().min(10, tv("message")).max(2000),
      }),
    [tv]
  );

  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: "", email: "", subject: "", message: "" },
    // Owner round §2 — validate on blur AND on change; the submit button
    // follows the shared dim-until-valid policy below.
    mode: "all",
  });
  const formIsValid = form.formState.isValid;

  const [sending, setSending] = useState(false);

  async function onSubmit(values: Values) {
    setSending(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      toast.success(t("success"));
      form.reset();
    } catch {
      toast.error(t("error"));
    } finally {
      setSending(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-extrabold">{t("title")}</CardTitle>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </CardHeader>
      <CardContent className="p-6 pt-0">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("name")}</FormLabel>
                    <FormControl>
                      <Input placeholder={t("namePlaceholder")} {...field} />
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
                    <FormLabel>{t("phone")}</FormLabel>
                    <FormControl>
                      <Input
                        dir="ltr"
                        inputMode="tel"
                        placeholder={t("phonePlaceholder")}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("email")}</FormLabel>
                  <FormControl>
                    <Input
                      dir="ltr"
                      type="email"
                      placeholder={t("emailPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("subject")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("subjectPlaceholder")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("message")}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder={t("messagePlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              variant="gold"
              disabled={sending || !formIsValid}
              className={cn(
                "w-full font-bold sm:w-auto",
                formIsValid && !sending
                  ? "shadow-gold"
                  : "opacity-50 shadow-none"
              )}
            >
              {sending ? (
                <>
                  <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                  {t("submitting")}
                </>
              ) : (
                <>
                  <Send className="me-2 size-4" aria-hidden="true" />
                  {t("submit")}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
