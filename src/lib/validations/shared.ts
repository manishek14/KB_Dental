/**
 * Shared field-validation foundation (owner round §2).
 *
 * ONE source of truth for every input across public + panel + admin:
 *  - normalization helpers (Persian/Arabic digits, Iranian mobile shapes)
 *  - explicit regex patterns (mobile `09\d{9}`, practical RFC-like email)
 *  - per-locale inline messages (fa / en / ar)
 *  - tiny validator functions returning `string | null` — the contract the
 *    shared <ValidatedField> component consumes (blur + debounced change),
 *    and that non-react-hook-form screens reuse directly.
 *
 * react-hook-form screens keep their zod schemas (no second form system):
 * these helpers are exported so schemas can compose the SAME regexes, e.g.
 * `z.string().regex(IR_MOBILE_PATTERN, ...)`.
 */

export type ValidationLocale = "fa" | "en" | "ar" | "de";

/** Persian (۰-۹) and Arabic (٠-٩) digits -> ASCII 0-9. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Iranian mobile normalizer: strips spaces/dashes/parens/ZWNJ, converts
 * Persian digits, and folds the accepted dial shapes onto the canonical
 * `09xxxxxxxxx` form (+98 / 0098 / 98 / leading 9).
 */
export function normalizePhoneInput(value: string): string {
  const digits = normalizeDigits(value).replace(/[\s\-().\u200c]/g, "");
  if (/^(\+98|0098|98)/.test(digits)) {
    const rest = digits.replace(/^\+?98/, "");
    return rest.startsWith("0") ? rest : `0${rest}`;
  }
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

/** Canonical Iranian mobile — the ONLY accepted stored shape. */
export const IR_MOBILE_PATTERN = /^09\d{9}$/;

/**
 * Practical RFC-like email: one @, no spaces, a dot-separated domain with a
 * 2+ letter TLD. Deliberately stricter than "contains @" — inline feedback
 * should teach the real shape — while staying far from the RFC rabbit hole.
 */
export const EMAIL_PATTERN =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** Existing site policy: min 8 chars incl. upper, lower and a symbol. */
export const PASSWORD_POLICY = {
  minLength: 8,
  upper: /[A-Z]/,
  lower: /[a-z]/,
  symbol: /[^A-Za-z0-9]/,
} as const;

interface ValidationMessages {
  required: string;
  email: string;
  phone: string;
  passwordWeak: string;
  name: string;
}

/**
 * Inline messages for the shared validators, per site locale. Forms that use
 * next-intl keep their own namespaces; these defaults serve <ValidatedField>
 * callers (testimonial/review form, newsletter, admin editors) so every
 * screen ships localized feedback without wiring a translator through.
 */
export const VALIDATION_MESSAGES: Record<ValidationLocale, ValidationMessages> = {
  fa: {
    required: "این فیلد الزامی است.",
    email: "نشانی ایمیل معتبر نیست.",
    phone: "شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).",
    passwordWeak:
      "رمز عبور باید حداقل ۸ نویسه شامل حرف بزرگ، حرف کوچک و یک نماد باشد.",
    name: "نام باید حداقل ۳ نویسه باشد.",
  },
  en: {
    required: "This field is required.",
    email: "Enter a valid email address.",
    phone: "Enter a valid Iranian mobile number (e.g. 09123456789).",
    passwordWeak:
      "Password must be at least 8 characters with an uppercase letter, a lowercase letter and a symbol.",
    name: "Name must be at least 3 characters.",
  },
  ar: {
    required: "هذا الحقل مطلوب.",
    email: "عنوان البريد الإلكتروني غير صالح.",
    phone: "رقم الهاتف المحمول الإيراني غير صالح (مثال: 09123456789).",
    passwordWeak:
      "يجب أن تكون كلمة المرور 8 أحرف على الأقل وتتضمن حرفًا كبيرًا وحرفًا صغيرًا ورمزًا.",
    name: "يجب أن يتكون الاسم من 3 أحرف على الأقل.",
  },
  de: {
    required: "Dieses Feld ist erforderlich.",
    email: "Geben Sie eine gültige E-Mail-Adresse ein.",
    phone: "Geben Sie eine gültige iranische Mobilnummer ein (z. B. 09123456789).",
    passwordWeak:
      "Das Passwort muss mindestens 8 Zeichen mit einem Großbuchstaben, einem Kleinbuchstaben und einem Symbol enthalten.",
    name: "Der Name muss mindestens 3 Zeichen lang sein.",
  },
};

/** `string | null` contract: message = invalid, null = valid. */
type Rule = (value: string, locale: ValidationLocale) => string | null;

/** Non-empty after trim. */
export const validateRequired: Rule = (value, locale) => {
  if (value.trim().length === 0) return VALIDATION_MESSAGES[locale].required;
  return null;
};

/** Name-ish required text (min 3 trimmed characters). */
export const validateName: Rule = (value, locale) => {
  const required = validateRequired(value, locale);
  if (required) return required;
  if (value.trim().length < 3) return VALIDATION_MESSAGES[locale].name;
  return null;
};

/** Optional email: empty passes, non-empty must match the pattern. */
export const validateOptionalEmail: Rule = (value, locale) => {
  const trimmed = normalizeDigits(value).trim();
  if (trimmed.length === 0) return null;
  if (!EMAIL_PATTERN.test(trimmed)) return VALIDATION_MESSAGES[locale].email;
  return null;
};

/** Required email (newsletter, review contact, …). */
export const validateEmail: Rule = (value, locale) => {
  const required = validateRequired(value, locale);
  if (required) return required;
  return validateOptionalEmail(value, locale);
};

/** Required Iranian mobile — accepts every dial shape, stores `09…`. */
export const validatePhone: Rule = (value, locale) => {
  const required = validateRequired(value, locale);
  if (required) return required;
  if (!IR_MOBILE_PATTERN.test(normalizePhoneInput(value))) {
    return VALIDATION_MESSAGES[locale].phone;
  }
  return null;
};

/** Existing policy: min length + upper + lower + symbol. */
export const validatePassword: Rule = (value, locale) => {
  const required = validateRequired(value, locale);
  if (required) return required;
  const policy = PASSWORD_POLICY;
  if (
    value.length < policy.minLength ||
    !policy.upper.test(value) ||
    !policy.lower.test(value) ||
    !policy.symbol.test(value)
  ) {
    return VALIDATION_MESSAGES[locale].passwordWeak;
  }
  return null;
};
