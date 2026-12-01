"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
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
import { cn } from "@/lib/utils";
import {
  createAppointmentSchema,
  type AppointmentFormValues,
} from "@/lib/validations/appointment";

/**
 * Real appointment booking against the Orchard Core backend:
 *   services   -> GET /api/clinic/services      (Banafsheh.Clinic)
 *   doctors    -> GET /api/clinic/doctors       (Banafsheh.Clinic)
 *   slots      -> GET /api/appointments/slots   (Banafsheh.Appointment)
 *   booking    -> POST /api/appointments        (Banafsheh.Appointment)
 * The backend assigns the tracking id (APT-XXXXXXXX) shown on success.
 */

interface OrchardService {
  contentItemId: string;
  title: string;
  durationMinutes: number;
  price: number | null;
}

interface OrchardDoctor {
  contentItemId: string;
  doctorUserId: string | null;
  fullName: string;
  specialty?: string;
}

interface OrchardSlot {
  date: string;
  startMinutes: number;
  endMinutes: number;
  available: boolean;
}

type FormStatus = "idle" | "success" | "error";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json()) as { ok: boolean; data?: T };
  if (!res.ok || !json.ok || json.data === undefined) {
    throw new Error("FETCH_FAILED");
  }
  return json.data;
}

function formatSlotTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AppointmentForm() {
  const t = useTranslations("appointment");
  const tv = useTranslations("appointment.validation");
  const locale = useLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [status, setStatus] = useState<FormStatus>("idle");
  const [reference, setReference] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [slots, setSlots] = useState<OrchardSlot[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);

  const schema = useMemo(() => createAppointmentSchema(tv), [tv]);

  const form = useForm<AppointmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      serviceId: "",
      doctorUserId: "",
      date: "",
      notes: "",
    },
  });

  const servicesQuery = useQuery({
    queryKey: ["booking-services"],
    queryFn: () => getJson<OrchardService[]>("/api/clinic/services"),
    staleTime: 5 * 60_000,
  });

  const doctorsQuery = useQuery({
    queryKey: ["booking-doctors"],
    queryFn: () => getJson<OrchardDoctor[]>("/api/clinic/doctors"),
    staleTime: 5 * 60_000,
  });

  const services = servicesQuery.data ?? [];
  const bookableDoctors = (doctorsQuery.data ?? []).filter(
    (d) => Boolean(d.doctorUserId)
  );

  const selectedService = services.find(
    (s) => s.contentItemId === form.watch("serviceId")
  );

  const isSubmitting = form.formState.isSubmitting;

  async function loadSlots(values: AppointmentFormValues): Promise<boolean> {
    setSlotsLoading(true);
    setSlotError(null);
    setSelectedSlot(null);
    setSlots(null);
    try {
      const duration = services.find(
        (s) => s.contentItemId === values.serviceId
      )?.durationMinutes;
      const data = await getJson<OrchardSlot[]>(
        `/api/appointments/slots?doctorUserId=${encodeURIComponent(
          values.doctorUserId
        )}&date=${values.date}&durationMinutes=${duration || 30}`
      );
      setSlots(data);
      return true;
    } catch {
      setSlotError(t("slotsLoadError"));
      return false;
    } finally {
      setSlotsLoading(false);
    }
  }

  const onInfo = form.handleSubmit(async (values) => {
    await loadSlots(values);
  });

  async function book(values: AppointmentFormValues, startMinutes: number) {
    setBooking(true);
    setSlotError(null);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, startMinutes }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { reference?: string };
        error?: string;
      };

      if (!res.ok || !json.ok) {
        if (json.error === "APPOINTMENT_SLOT_UNAVAILABLE") {
          setSlotError(t("slotUnavailable"));
          await loadSlots(values);
          return;
        }
        throw new Error(json.error ?? "SERVER");
      }

      setReference(json.data?.reference ?? null);
      setStatus("success");
      form.reset();
      setSlots(null);
      setSelectedSlot(null);
    } catch {
      setSlotError(null);
      setStatus("error");
      toast.error(t("errorTitle"), { description: t("errorMessage") });
    } finally {
      setBooking(false);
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
            onSubmit={onInfo}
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
                name="serviceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("service")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={
                              servicesQuery.isLoading
                                ? t("loading")
                                : t("servicePlaceholder")
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-72">
                        {services.map((service) => (
                          <SelectItem
                            key={service.contentItemId}
                            value={service.contentItemId}
                          >
                            {service.title}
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
                name="doctorUserId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("doctor")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={
                              doctorsQuery.isLoading
                                ? t("loading")
                                : t("doctorPlaceholder")
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-72">
                        {bookableDoctors.map((doctor) => (
                          <SelectItem
                            key={doctor.doctorUserId ?? doctor.contentItemId}
                            value={doctor.doctorUserId ?? ""}
                          >
                            {doctor.fullName}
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
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("date")}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="date"
                        min={todayLocalIso()}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem className="sm:col-span-1">
                    <FormLabel>{t("notes")}</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={1}
                        placeholder={t("notesPlaceholder")}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Available slots (loaded after the info step validates) */}
            {(slotsLoading || slots) && (
              <div className="rounded-input border border-border/60 bg-muted/30 p-4">
                <p className="mb-3 text-sm font-bold">
                  {t("slotsTitle")}
                  {selectedService ? ` — ${selectedService.title}` : ""}
                </p>
                {slotsLoading ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    {t("loading")}
                  </p>
                ) : slots && slots.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {slots.map((slot) => (
                      <button
                        key={`${slot.startMinutes}`}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.startMinutes)}
                        aria-pressed={selectedSlot === slot.startMinutes}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-sm font-bold transition-colors",
                          slot.available
                            ? selectedSlot === slot.startMinutes
                              ? "border-gold bg-gold text-gold-foreground shadow-gold"
                              : "border-border bg-card hover:border-gold/60 hover:bg-gold/10"
                            : "cursor-not-allowed border-border/40 bg-muted/40 text-muted-foreground line-through opacity-60"
                        )}
                        title={
                          slot.available
                            ? undefined
                            : t("slotUnavailable")
                        }
                      >
                        <span dir="ltr">{formatSlotTime(slot.startMinutes)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("noSlots")}</p>
                )}
              </div>
            )}

            {slotError && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
              >
                {slotError}
              </p>
            )}

            {status === "error" && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
              >
                {t("errorMessage")}
              </p>
            )}

            {selectedSlot === null ? (
              <Button
                type="submit"
                variant="gold"
                disabled={isSubmitting || slotsLoading}
                className="w-full sm:w-auto"
              >
                {isSubmitting || slotsLoading ? (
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
                    {slots ? t("reloadSlots") : t("submit")}
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                variant="gold"
                onClick={() =>
                  void book(form.getValues(), selectedSlot)
                }
                disabled={booking}
                className="w-full sm:w-auto"
              >
                {booking ? (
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
                    {t("confirmBooking", {
                      time: formatSlotTime(selectedSlot),
                    })}
                  </>
                )}
              </Button>
            )}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
