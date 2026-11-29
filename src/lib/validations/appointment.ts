import { z } from "zod";

type TranslateFn = (key: string) => string;

/**
 * Appointment booking validation schema (Zod).
 * Built as a factory so validation messages are fully translated.
 */
export function createAppointmentSchema(t: TranslateFn) {
  return z.object({
    fullName: z.string().min(3, t("nameRequired")),
    phone: z.string().regex(/^(\+98|0)?9\d{9}$/, t("phoneInvalid")),
    service: z.string().min(1, t("serviceRequired")),
    preferredDate: z.string().optional(),
    notes: z.string().max(500, t("notesTooLong")).optional(),
  });
}

export type AppointmentFormValues = z.infer<
  ReturnType<typeof createAppointmentSchema>
>;
