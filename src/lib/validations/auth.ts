import { z } from "zod";

type TranslateFn = (key: string) => string;

/**
 * Auth validation schemas (Zod) for the future patient
 * sign-in / sign-up flows backed by the Banafsheh.Identity module.
 */
export function createLoginSchema(t: TranslateFn) {
  return z.object({
    phone: z.string().regex(/^(\+98|0)?9\d{9}$/, t("phoneInvalid")),
    password: z.string().min(8, t("passwordTooShort")),
  });
}

export function createRegisterSchema(t: TranslateFn) {
  return createLoginSchema(t)
    .extend({
      fullName: z.string().min(3, t("nameRequired")),
      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t("passwordMismatch"),
      path: ["confirmPassword"],
    });
}
