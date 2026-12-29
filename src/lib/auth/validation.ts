import { z } from "zod";
import { detectIdentifier, normalizePhone } from "./phone";

/**
 * Zod schemas for the Banafsheh.Identity auth flows.
 * Kept framework-free so both the route handlers and the client
 * forms can reuse them. Error codes (AUTH_*) are translated by the
 * `auth.errors` i18n namespace.
 */

export const fullNameSchema = z
  .string()
  .trim()
  .min(3, "AUTH_NAME_TOO_SHORT")
  .max(80, "AUTH_NAME_TOO_LONG");

export const phoneSchema = z
  .string()
  .transform((value) => normalizePhone(value) ?? value)
  .refine((value) => /^09\d{9}$/.test(value), {
    message: "AUTH_INVALID_PHONE",
  });

export const emailSchema = z
  .string()
  .trim()
  .max(120, "AUTH_EMAIL_TOO_LONG")
  .refine((value) => detectIdentifier(value) === "email", {
    message: "AUTH_INVALID_EMAIL",
  })
  .transform((value) => value.toLowerCase());

/**
 * Single login identifier: an email address OR an Iranian mobile number.
 */
export const identifierSchema = z
  .string()
  .trim()
  .min(3, "AUTH_IDENTIFIER_REQUIRED")
  .refine((value) => detectIdentifier(value) !== "invalid", {
    message: "AUTH_INVALID_IDENTIFIER",
  });

export const passwordSchema = z
  .string()
  .min(8, "AUTH_PASSWORD_TOO_SHORT")
  .max(72, "AUTH_PASSWORD_TOO_LONG");

/** Step 1 of the two-step register flow (info -> mobile OTP verification). */
export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    phone: phoneSchema,
    email: emailSchema.optional().or(z.literal("").transform(() => undefined)),
    password: passwordSchema,
    locale: z.enum(["fa", "en", "ar", "de"]).default("fa"),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

/** Client-side register form (adds the confirm-password rule). */
export const registerFormSchema = registerSchema
  .extend({ confirmPassword: z.string() })
  .refine((values) => values.password === values.confirmPassword, {
    message: "AUTH_PASSWORD_MISMATCH",
    path: ["confirmPassword"],
  });

export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export const otpSendSchema = z
  .object({
    identifier: identifierSchema,
    purpose: z.enum(["login", "register"]),
  })
  .strict();

export type OtpSendInput = z.infer<typeof otpSendSchema>;

export const otpVerifySchema = z
  .object({
    identifier: identifierSchema,
    code: z.string().trim().regex(/^\d{6}$/, "AUTH_INVALID_CODE"),
    purpose: z.enum(["login", "register"]),
  })
  .strict();

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

/** Login with password; the identifier may be an email or a mobile. */
export const loginPasswordSchema = z
  .object({
    identifier: identifierSchema,
    password: passwordSchema,
  })
  .strict();

export type LoginPasswordInput = z.infer<typeof loginPasswordSchema>;

/** Ask the server which identity lives behind a login identifier. */
export const loginIdentifySchema = z
  .object({ identifier: identifierSchema })
  .strict();

export type LoginIdentifyInput = z.infer<typeof loginIdentifySchema>;
