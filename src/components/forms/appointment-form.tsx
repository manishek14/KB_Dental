"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import DatePicker from "react-multi-date-picker";
import DateObject from "react-date-object";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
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
  isBlockedBookingDayIso,
  holidayNameIso,
} from "@/lib/iran-holidays";
import { JALALI_WEEKDAY_LETTERS } from "@/lib/jalali-weekdays";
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
 *
 * State rules enforced here:
 *   - changing service / doctor / date invalidates loaded slots and the
 *     selected time, so a booking can never be made with stale data;
 *   - out-of-order slot responses are discarded (monotonic request id);
 *   - the confirm step re-validates the whole form before submitting;
 *   - a ref guard blocks double submits from rapid clicks;
 *   - "today" is computed in the clinic time zone (Asia/Tehran), not the
 *     browser's, so past dates are impossible to select from any locale.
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

/**
 * Jalali booking date (owner requirement): the visible picker is the
 * Iranian (Persian) calendar with Persian month/day names and digits, while
 * the form value stays the ISO Gregorian string the backend contract already
 * expects (slots API + zod schema are untouched — one conversion path).
 */
function toGregorianIso(date: DateObject): string {
  return date.convert(gregorian, gregorian_en).format("YYYY-MM-DD");
}

/** Today's date in the clinic's time zone (Asia/Tehran), as yyyy-MM-dd. */
export function tehranTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    // en-CA/timeZone are universally supported; this is a defensive fallback.
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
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
  const [slotsLoadedFor, setSlotsLoadedFor] = useState<string | null>(null);

  // Monotonic request id: only the latest slots request may update state.
  const slotsReqRef = useRef(0);
  // Ref-based guard: rapid double clicks must never fire two bookings.
  const bookingRef = useRef(false);

  const todayIso = tehranTodayIso();

  // ----- server data (react-query) -----
  const servicesQuery = useQuery({
    queryKey: ["booking-services"],
    queryFn: () => getJson<OrchardService[]>("/api/clinic/services"),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const doctorsQuery = useQuery({
    queryKey: ["booking-doctors"],
    queryFn: () => getJson<OrchardDoctor[]>("/api/clinic/doctors"),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  // Owner §5 — the holiday registry is now MAINTAINED upstream: the server
  // merges an actively-updated dataset over the static engine (keeping the
  // owner-directed overrides winning last) and serves it from /api/holidays,
  // itself edge-cached for an hour. The fetch is strictly additive — on
  // failure the static engine below already blocks Fridays and the known
  // holidays, so the booking UI never waits on or breaks with this request.
  const holidaysQuery = useQuery({
    queryKey: ["booking-holidays"],
    queryFn: () =>
      getJson<{
        holidays: Record<string, string>;
        source: string;
        fetchedAt: string | null;
      }>("/api/holidays"),
    staleTime: 30 * 60_000,
    retry: 1,
  });

  const services = servicesQuery.data ?? [];
  const bookableDoctors = (doctorsQuery.data ?? []).filter(
    (d) => Boolean(d.doctorUserId)
  );

  // Merged blocker: server-side the dataset wins over the engine map and the
  // owner overrides win last; the client only consumes the flat record.
  // Fridays are never part of the holiday record, so the static check stays
  // responsible for them.
  const holidayOverrideMap = useMemo(
    () => new Map(Object.entries(holidaysQuery.data?.holidays ?? {})),
    [holidaysQuery.data]
  );
  const isBlockedDay = useCallback(
    (iso: string) => holidayOverrideMap.has(iso) || isBlockedBookingDayIso(iso),
    [holidayOverrideMap]
  );
  const closedDayName = useCallback(
    (iso: string) => holidayOverrideMap.get(iso) ?? holidayNameIso(iso),
    [holidayOverrideMap]
  );

  const schema = useMemo(
    () => createAppointmentSchema(tv, todayIso, isBlockedDay),
    [tv, todayIso, isBlockedDay]
  );

  // Jalali picker anchors: today as the earliest bookable day (Gregorian
  // DateObject — the picker compares timestamps, display calendar is free).
  const minimumDate = useMemo(
    () => new DateObject({ date: todayIso, format: "YYYY-MM-DD" }),
    [todayIso]
  );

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
    // Fix 7 — live validity: the submit button follows the newsletter
    // policy (dimmed + disabled until required fields are valid, vivid
    // gold the moment they are). Owner round §2 upgraded the mode to
    // "all": fields validate on blur AND on change, never only at submit.
    mode: "all",
  });

  // watched values used for invalidation and slot loading.
  // The react-hooks compiler treats useForm().watch as an incompatible
  // library API and skips compilation; reading watched values synchronously
  // here is intentional and safe.
  // eslint-disable-next-line react-hooks/incompatible-library
  const serviceId = form.watch("serviceId");
  const doctorUserId = form.watch("doctorUserId");
  const dateValue = form.watch("date");

  // Display string for the Jalali picker trigger — computed from the FORM
  // value so the input can never show a date the form doesn't actually hold
  // (the library renders "today" for an empty value, which would lie about
  // the form state and dim the submit while a date appears selected).
  const jalaliDisplay = useMemo(
    () =>
      dateValue
        ? new DateObject({
            date: dateValue,
            format: "YYYY-MM-DD",
          })
            .convert(persian, persian_fa)
            .format("YYYY/MM/DD")
        : "",
    [dateValue]
  );

  const selectedService = services.find((s) => s.contentItemId === serviceId);

  const isSubmitting = form.formState.isSubmitting;
  // Fix 7 — dim-until-valid submit gate (newsletter parity).
  const formIsValid = form.formState.isValid;
  const infoSubmitBlocked = !formIsValid || isSubmitting || slotsLoading;

  // ----- invalidation: any scheduling-relevant change clears stale slot state -----
  useEffect(() => {
    // Called whenever serviceId / doctorUserId / date changes after user input;
    // previously loaded slots, the selected time and stale errors become invalid.
    setSlots(null);
    setSelectedSlot(null);
    setSlotError(null);
    setSlotsLoadedFor(null);
    setStatus((prev) => (prev === "error" ? "idle" : prev));
  }, [serviceId, doctorUserId, dateValue]);

  async function loadSlots(values: AppointmentFormValues): Promise<boolean> {
    const reqId = ++slotsReqRef.current;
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
      if (slotsReqRef.current !== reqId) {
        return false; // a newer request superseded this one
      }
      setSlots(data);
      setSlotsLoadedFor(`${values.serviceId}|${values.doctorUserId}|${values.date}`);
      return true;
    } catch {
      if (slotsReqRef.current !== reqId) {
        return false;
      }
      setSlotError(t("slotsLoadError"));
      return false;
    } finally {
      if (slotsReqRef.current === reqId) {
        setSlotsLoading(false);
      }
    }
  }

  const onInfo = form.handleSubmit(async (values) => {
    await loadSlots(values);
  });

  async function book(values: AppointmentFormValues, startMinutes: number) {
    if (bookingRef.current) return;
    bookingRef.current = true;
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
      setSlotError(null);
      setSlotsLoadedFor(null);
    } catch {
      setSlotError(null);
      setStatus("error");
      toast.error(t("errorTitle"), { description: t("errorMessage") });
    } finally {
      bookingRef.current = false;
      setBooking(false);
    }
  }

  /** Confirm step: re-validate everything, then book the selected slot. */
  const onConfirm = async () => {
    const valid = await form.trigger();
    if (!valid || selectedSlot === null) return;
    // Defensive: the slots shown must belong to the current scheduling inputs.
    const values = form.getValues();
    const fingerprint = `${values.serviceId}|${values.doctorUserId}|${values.date}`;
    if (slotsLoadedFor !== fingerprint) {
      setSlotError(t("slotsLoadError"));
      await loadSlots(values);
      return;
    }
    await book(values, selectedSlot);
  };

  const slotsFingerprint =
    serviceId && doctorUserId && dateValue
      ? `${serviceId}|${doctorUserId}|${dateValue}`
      : null;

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
                        <SelectTrigger className="h-11 w-full rounded-input bg-card/60 backdrop-blur-sm">
                          <SelectValue
                            placeholder={
                              servicesQuery.isLoading
                                ? t("loading")
                                : t("servicePlaceholder")
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      {/* Glass picker (audit §4B): frosted surface, hairline
                          border, soft card depth and the shared iOS-like
                          spring entrance — Radix keeps it inside the viewport
                          on mobile and handles touch/keyboard/RTL. */}
                      <SelectContent
                        className="max-h-72 rounded-card border-border/70 bg-popover/90 shadow-card backdrop-blur-md data-[state=open]:animate-menu-spring-in data-[state=closed]:animate-menu-spring-out"
                      >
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
                        <SelectTrigger className="h-11 w-full rounded-input bg-card/60 backdrop-blur-sm">
                          <SelectValue
                            placeholder={
                              doctorsQuery.isLoading
                                ? t("loading")
                                : t("doctorPlaceholder")
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent
                        className="max-h-72 rounded-card border-border/70 bg-popover/90 shadow-card backdrop-blur-md data-[state=open]:animate-menu-spring-in data-[state=closed]:animate-menu-spring-out"
                      >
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
                      {/* Jalali (Persian) calendar picker — Persian months,
                          Persian digits, RTL. The value written into the form
                          is converted to the ISO Gregorian string the API
                          already expects; past days are not selectable. The
                          trigger reuses our own Input (glass token styles). */}
                      <DatePicker
                        containerClassName="booking-jalali"
                        className="rmdp-glass"
                        calendar={persian}
                        locale={persian_fa}
                        minDate={minimumDate}
                        weekDays={JALALI_WEEKDAY_LETTERS}
                        mapDays={({ date }) => {
                          // Owner §2 — Fridays and official Iranian public
                          // holidays are never bookable: muted red in the
                          // grid, disabled so they cannot be selected (no
                          // time slots can ever be requested for them).
                          // Owner §5 — the day set is the MERGED registry:
                          // the maintained dataset's entries over the static
                          // engine, so a closure the engine doesn't know yet
                          // greys out as soon as /api/holidays answers; the
                          // tooltip prefers the dataset's Persian name.
                          // NOTE: the library strips custom classNames from
                          // disabled cells, so the muted-rose tone travels as
                          // an inline style on the day span (lib passes
                          // unknown props through); title = tooltip.
                          const iso = toGregorianIso(date);
                          if (!isBlockedDay(iso)) return;
                          const holiday = closedDayName(iso);
                          return {
                            disabled: true,
                            title: holiday
                              ? `${holiday} — ${t("closedDayHint")}`
                              : t("closedDayHint"),
                            style: {
                              color: "var(--destructive)",
                              background:
                                "color-mix(in oklab, var(--destructive) 10%, transparent)",
                              borderRadius: "999px",
                            },
                          };
                        }}
                        value={
                          field.value
                            ? new DateObject({
                                date: field.value,
                                format: "YYYY-MM-DD",
                              }).convert(persian, persian_fa)
                            : ""
                        }
                        onChange={(value) => {
                          if (!value || Array.isArray(value)) {
                            field.onChange("");
                            return;
                          }
                          field.onChange(toGregorianIso(value));
                        }}
                        render={(_, openCalendar) => (
                          <Input
                            readOnly
                            value={jalaliDisplay}
                            onClick={openCalendar}
                            aria-label={t("date")}
                          />
                        )}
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

            {/* Services load failure — never show a silent empty list */}
            {servicesQuery.isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  {t("servicesError")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void servicesQuery.refetch()}
                >
                  <RefreshCw className="me-2 size-3.5" aria-hidden="true" />
                  {t("retry")}
                </Button>
              </div>
            )}

            {/* Doctors load failure — never show a silent empty list */}
            {doctorsQuery.isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  {t("doctorsError")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void doctorsQuery.refetch()}
                >
                  <RefreshCw className="me-2 size-3.5" aria-hidden="true" />
                  {t("retry")}
                </Button>
              </div>
            )}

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
                        data-mgb=""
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
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2"
              >
                <p className="text-sm font-semibold text-destructive">{slotError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={slotsLoading || slotsFingerprint === null}
                  onClick={async () => {
                    const valid = await form.trigger(["serviceId", "doctorUserId", "date"]);
                    if (!valid) return;
                    await loadSlots(form.getValues());
                  }}
                >
                  <RefreshCw className="me-2 size-3.5" aria-hidden="true" />
                  {t("retry")}
                </Button>
              </div>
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
                disabled={infoSubmitBlocked}
                aria-disabled={infoSubmitBlocked}
                className={cn(
                  "w-full sm:w-auto",
                  formIsValid && !isSubmitting && !slotsLoading
                    // Valid → FULL vivid gold (owner: the ready CTA must not
                    // look lifeless — the mobile glass tint override is
                    // cancelled while the button is actionable).
                    ? "bg-gold! shadow-gold"
                    : "shadow-none opacity-50"
                )}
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
                onClick={() => void onConfirm()}
                disabled={booking}
                className="w-full bg-gold! sm:w-auto"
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
