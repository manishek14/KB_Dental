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
import { pickLocalized } from "@/lib/utils/localize";
import {
  isBlockedBookingDayIso,
  isFridayIso,
  holidayNameIso,
} from "@/lib/iran-holidays";
import { JalaliDateField } from "@/components/forms/jalali-date-field";
import { GregorianDateField } from "@/components/forms/gregorian-date-field";
import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import gregorianEn from "react-date-object/locales/gregorian_en";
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
  // Full locale block from the Orchard DTO (owner round 2026-12-30 §3A):
  // option labels must follow the active locale, never dump Persian.
  titleEn?: string | null;
  titleAr?: string | null;
  titleDe?: string | null;
}

interface OrchardDoctor {
  contentItemId: string;
  doctorUserId: string | null;
  fullName: string;
  specialty?: string;
  nameEn?: string | null;
  nameAr?: string | null;
  nameDe?: string | null;
  specialtyEn?: string | null;
  specialtyAr?: string | null;
  specialtyDe?: string | null;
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
        coverage?: { solarYears?: string; lunarWindow?: string[] };
      }>("/api/holidays"),
    staleTime: 30 * 60_000,
    retry: 1,
  });

  // Owner round §9 — LAZY per-month scope: the calendar reports its visible
  // (Jalali year, month); each month fetches /api/holidays?year&month
  // (react-query caches by year/month) so far-future years are covered even
  // beyond the engine's solar window — missing dataset years degrade
  // honestly (coverage metadata) and never fabricate lunar closures.
  const [visibleMonth, setVisibleMonth] = useState<{
    jy: number;
    jm: number;
  } | null>(null);
  const monthHolidaysQuery = useQuery({
    queryKey: ["booking-holidays-month", visibleMonth?.jy, visibleMonth?.jm],
    queryFn: () =>
      getJson<{
        holidays: Record<string, string>;
        source: string;
        coverage?: { solarYears?: string; lunarWindow?: string[] };
      }>(
        `/api/holidays?year=${visibleMonth!.jy}&month=${visibleMonth!.jm}`,
      ),
    enabled: Boolean(visibleMonth),
    staleTime: 30 * 60_000,
    retry: 1,
  });

  const services = servicesQuery.data ?? [];
  const bookableDoctors = (doctorsQuery.data ?? []).filter(
    (d) => Boolean(d.doctorUserId)
  );

  // Owner round 2026-12-30 §3A — option labels follow the ACTIVE locale:
  // de → German service/doctor names, en/ar their own strings, fa Persian.
  // Values stay the stable contentItemId / doctorUserId either way.
  const serviceLabel = useCallback(
    (service: OrchardService) => pickLocalized(service, "title", locale),
    [locale]
  );
  const doctorLabel = useCallback(
    (doctor: OrchardDoctor) => {
      const name = pickLocalized(doctor, "name", locale);
      return name || doctor.fullName;
    },
    [locale]
  );

  // Merged blocker: server-side the dataset wins over the engine map and the
  // owner overrides win last; the client only consumes the flat record.
  // Fridays are never part of the holiday record, so the static check stays
  // responsible for them.
  //
  // Owner round §8 (holiday single-day): when the merged registry has
  // answered it ALREADY contains every engine entry (the merge is
  // engine ∪ dataset with drift ghosts removed) — re-OR-ing the raw engine
  // map here would resurrect the ±1 ghost cells the merge just dropped
  // (Dey 1405 مبعث on ۱۵+۱۶ دی). The engine check remains the FALLBACK for
  // the unreachable-API case only.
  const holidayOverrideMap = useMemo(
    () => new Map(Object.entries(holidaysQuery.data?.holidays ?? {})),
    [holidaysQuery.data]
  );
  const isBlockedDay = useCallback(
    (iso: string) =>
      holidayOverrideMap.size > 0
        ? holidayOverrideMap.has(iso) || isFridayIso(iso)
        : isBlockedBookingDayIso(iso),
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

  // Hotfix §8 — doctor preselect relayed by the home page's anchor
  // controller (AppointmentAnchorController, sessionStorage one-shot). The
  // event can fire before the doctors query resolves, so the id waits in a
  // ref and is applied the moment the doctor list exists.
  const presetDoctorRef = useRef<string | null>(null);
  useEffect(() => {
    const applyPreset = () => {
      const id = presetDoctorRef.current;
      if (!id) return;
      const hit = (doctorsQuery.data ?? []).find(
        (d) => d.doctorUserId === id
      );
      if (hit?.doctorUserId) {
        form.setValue("doctorUserId", hit.doctorUserId, {
          shouldValidate: true,
        });
        presetDoctorRef.current = null;
      }
    };
    const onPreset = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (typeof id === "string" && id) {
        presetDoctorRef.current = id;
        applyPreset();
      }
    };
    window.addEventListener("booking:preset-doctor", onPreset);
    applyPreset();
    return () => window.removeEventListener("booking:preset-doctor", onPreset);
  }, [doctorsQuery.data, form]);

  // Owner round §7 — service preselect («رزرو این خدمت» on the services
  // grid), same one-shot relay as the doctor preset above. The preset IS the
  // Orchard contentItemId the service Select is keyed on, so it applies the
  // moment the services list resolves (servicesQuery, not doctorsQuery).
  const presetServiceRef = useRef<string | null>(null);
  useEffect(() => {
    const applyPreset = () => {
      const id = presetServiceRef.current;
      if (!id) return;
      if (services.some((s) => s.contentItemId === id)) {
        form.setValue("serviceId", id, { shouldValidate: true });
        presetServiceRef.current = null;
      }
    };
    const onPreset = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (typeof id === "string" && id) {
        presetServiceRef.current = id;
        applyPreset();
      }
    };
    window.addEventListener("booking:preset-service", onPreset);
    applyPreset();
    return () => window.removeEventListener("booking:preset-service", onPreset);
  }, [services, form]);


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
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                            {serviceLabel(service)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                            {doctorLabel(doctor)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                      {/* Owner round 2026-12-30 §3B — the calendar follows the
                          LOCALE: fa keeps the irani-calendar (Jalali) picker;
                          en | ar | de get the Gregorian month grid with
                          locale month/weekday names. BOTH wrap the same
                          contract (ISO Gregorian on the wire) and the same
                          blocked-day predicate, so Fridays + official Iranian
                          holidays are dead cells on the equivalent Gregorian
                          dates too (16 Dey ≈ 6 January) — and the slots API
                          + zod schema reject them server-side as before.
                          Past days are blocked by minDate in both modes. */}
                      {locale === "fa" ? (
                        <JalaliDateField
                          value={field.value}
                          onChange={field.onChange}
                          placeholder={t("datePlaceholder")}
                          minDateIso={todayIso}
                          aria-label={t("date")}
                          mode="booking"
                          onVisibleMonthChange={(jy, jm) =>
                            setVisibleMonth({ jy, jm })
                          }
                          isBlockedIso={isBlockedDay}
                          getBlockedMessage={(iso) => {
                            const holiday = closedDayName(iso);
                            return holiday
                              ? `${holiday} — ${t("closedDayHint")}`
                              : t("closedDayHint");
                          }}
                        />
                      ) : (
                        <GregorianDateField
                          locale={locale}
                          value={field.value}
                          onChange={field.onChange}
                          placeholder={t("datePlaceholder")}
                          minDateIso={todayIso}
                          aria-label={t("date")}
                          isBlockedIso={isBlockedDay}
                          getBlockedMessage={(iso) => {
                            const holiday = closedDayName(iso);
                            return holiday
                              ? `${holiday} — ${t("closedDayHint")}`
                              : t("closedDayHint");
                          }}
                          onVisibleMonthChange={(gy, gm) => {
                            // /api/holidays is keyed by JALALI year/month —
                            // convert the visible Gregorian month through the
                            // same react-date-object path the rest of the
                            // booking stack uses (one conversion engine).
                            const j = new DateObject({
                              calendar: gregorian,
                              year: gy,
                              month: gm,
                              day: 1,
                            })
                              .convert(persian, gregorianEn);
                            // react-date-object types year/month as the
                            // CalendarDate union — coerce to plain numbers.
                            setVisibleMonth({
                              jy: Number(j.year),
                              jm: Number(j.month),
                            });
                          }}
                        />
                      )}
                    </FormControl>
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                    <div className="min-h-10">
                      <FormMessage />
                    </div>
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
                  {selectedService ? ` — ${serviceLabel(selectedService)}` : ""}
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
