import { z } from "zod";
import { isBlockedBookingDayIso } from "@/lib/iran-holidays";

type TranslateFn = (key: string) => string;

/**
 * Appointment booking validation schema (Zod) for the REAL Orchard
 * appointment API. Built as a factory so validation messages are fully
 * translated. The server route re-validates independently.
 *
 * `todayIso` is "today" in the CLINIC time zone (Asia/Tehran), computed by the
 * caller — never the raw browser clock — so past dates are rejected regardless
 * of the visitor's device time zone.
 *
 * Owner round — Fridays and official Iranian public holidays are never
 * bookable (the Jalali picker also greys them out; this refine is the
 * belt-and-braces guard so a stale/pre-filled date can never slip through).
 */
export function createAppointmentSchema(t: TranslateFn, todayIso?: string) {
  return z
    .object({
      fullName: z.string().min(3, t("nameRequired")),
      phone: z.string().regex(/^(\+98|0)?9\d{9}$/, t("phoneInvalid")),
      email: z
        .string()
        .refine((value) => value.includes("@"), t("emailInvalid"))
        .optional()
        .or(z.literal("")),
      serviceId: z.string().min(1, t("serviceRequired")),
      doctorUserId: z.string().min(1, t("doctorRequired")),
      date: z
        .string()
        .min(1, t("dateRequired"))
        .refine(
          (value) => !todayIso || value >= todayIso,
          t("datePast")
        )
        .refine(
          (value) => !isBlockedBookingDayIso(value),
          t("dateClosedDay")
        ),
      notes: z.string().max(500, t("notesTooLong")).optional(),
    });
}

export type AppointmentFormValues = z.infer<
  ReturnType<typeof createAppointmentSchema>
>;
