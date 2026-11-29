"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDirection } from "@/i18n/routing";
import { serviceOptions } from "@/lib/utils/constants";
import {
  createAppointmentSchema,
  type AppointmentFormValues,
} from "@/lib/validations/appointment";

type FormStatus = "idle" | "success" | "error";

export function AppointmentForm() {
  const t = useTranslations("appointment");
  const tv = useTranslations("appointment.validation");
  const ts = useTranslations("services");
  const locale = useLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [status, setStatus] = useState<FormStatus>("idle");
  const [reference, setReference] = useState<string | null>(null);

  const schema = useMemo(() => createAppointmentSchema(tv), [tv]);

  const form = useForm<AppointmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: "",
      phone: "",
      service: "",
      preferredDate: "",
      notes: "",
    },
  });

  const isSubmitting = form.formState.isSubmitting;

  async function onSubmit(values: AppointmentFormValues) {
    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      const data = (await response.json()) as { reference?: string };
      setReference(data.reference ?? null);
      setStatus("success");
      form.reset();
    } catch {
      setStatus("error");
      toast.error(t("errorTitle"), { description: t("errorMessage") });
    }
  }

  if (status === "success") {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
            <CheckCircle2 className="size-8 text-gold" aria-hidden="true" />
          </span>
          <h3 className="text-xl font-extrabold">{t("successTitle")}</h3>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            {t("successMessage")}
          </p>
          {reference ? (
            <div className="flex items-center gap-2 rounded-input border border-gold/30 bg-gold/5 px-4 py-2 text-sm">
              <span className="text-muted-foreground">{t("reference")}:</span>
              <span dir="ltr" className="font-bold text-gold">
                {reference}
              </span>
            </div>
          ) : null}
          <Button variant="outline" onClick={() => setStatus("idle")}>
            {t("another")}
            <ForwardIcon className="ms-2 size-4" aria-hidden="true" />
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-6">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="fullName"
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
                        type="tel"
                        dir="ltr"
                        placeholder={t("phonePlaceholder")}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="service"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("service")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder={t("servicePlaceholder")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {serviceOptions.map((service) => (
                          <SelectItem key={service} value={service}>
                            {ts(`${service}.name`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="preferredDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("preferredDate")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("notes")}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder={t("notesPlaceholder")}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              variant="gold"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="me-2 size-4 animate-spin"
                    aria-hidden="true"
                  />
                  {t("submitting")}
                </>
              ) : (
                <>
                  <CalendarCheck className="me-2 size-4" aria-hidden="true" />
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
