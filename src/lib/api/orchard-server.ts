/**
 * Server-side client for the REAL Orchard Core backend (Banafsheh.Web, .NET 8).
 *
 * Every authenticated frontend request uses the Orchard JWT pair stored in
 * httpOnly cookies:
 *   - bs_access  : short-lived access token (JWT, ~2h)
 *   - bs_refresh : long-lived refresh token (rotated on every refresh, 14d)
 *
 * The tokens are issued by the Banafsheh.Identity module
 * (POST /api/auth/register -> /api/auth/verify-otp -> tokens, POST /api/auth/login).
 */

import { cookies } from "next/headers";

const ORCHARD_BASE_FALLBACK = "http://127.0.0.1:3005/orchard";

export const ORCHARD_BASE =
  process.env.ORCHARD_BASE_URL ?? ORCHARD_BASE_FALLBACK;

// Audit §2: in production the loopback default is only correct when the
// Orchard process shares this host/network namespace (bare-metal, or the
// compose file which now sets ORCHARD_BASE_URL explicitly). A missing
// variable inside a standalone container silently points every Orchard call
// at the web container itself — warn once so the failure mode is diagnosable
// instead of looking like an empty clinic.
if (
  process.env.NODE_ENV === "production" &&
  process.env.ORCHARD_BASE_URL === undefined &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  console.warn(
    "[orchard] ORCHARD_BASE_URL is not set — falling back to " +
      `${ORCHARD_BASE_FALLBACK}. Correct ONLY for bare-metal single-host ` +
      "setups; inside Docker set it to http://orchard:3005/orchard " +
      "(docker-compose.yml does this automatically)."
  );
}

export const ORCHARD_API_BASE = `${ORCHARD_BASE}/api`;

export const ACCESS_COOKIE = "bs_access";
export const REFRESH_COOKIE = "bs_refresh";

export const ACCESS_TTL_SECONDS = 2 * 60 * 60; // access token default: 2h
export const REFRESH_TTL_SECONDS = 14 * 24 * 60 * 60; // refresh token: 14d

export interface OrchardTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAtUtc?: string;
}

export interface OrchardMe {
  userId: string;
  userName: string;
  email?: string | null;
  phoneNumber?: string | null;
  fullName: string;
  isVerified: boolean;
  roles: string[];
}

/** Response of POST /api/auth/login and POST /api/auth/verify-otp. */
export interface OrchardLoginResponse {
  userId: string;
  tokens: {
    accessToken: string;
    refreshToken: string;
    accessTokenExpiresAtUtc?: string;
  };
  user: OrchardMe;
}
export interface OrchardResult<T> {
  status: number;
  data: T | null;
}

export async function orchardFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<OrchardResult<T>> {
  // Bound EVERY upstream call. An unreachable/hanging Orchard (firewall drop,
  // cold backend, dead upstream host) must fail FAST so server-rendered pages
  // degrade gracefully through the status-aware helpers instead of hanging
  // the whole request — this is exactly what deployment warmup probes hit
  // (WARMUP_FAILED: GET / hung past the 90 s health window because a hanging
  // TCP connect has no default timeout in undici). Override per call via
  // init.signal; override globally via ORCHARD_FETCH_TIMEOUT_MS.
  const timeoutMs = Number(process.env.ORCHARD_FETCH_TIMEOUT_MS ?? 10_000);

  try {
    const response = await fetch(`${ORCHARD_API_BASE}${path}`, {
      ...init,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });

    const isJson = (response.headers.get("content-type") ?? "").includes(
      "application/json",
    );
    const data = isJson
      ? ((await response.json().catch(() => null)) as T)
      : null;

    return { status: response.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

/** Orchard auth error codes -> the frontend i18n keys (auth.errors.*). */
const AUTH_ERROR_MAP: Record<string, string> = {
  invalid_phone: "AUTH_INVALID_PHONE",
  invalid_email: "AUTH_INVALID_EMAIL",
  phone_taken: "AUTH_PHONE_TAKEN",
  email_taken: "AUTH_EMAIL_TAKEN",
  user_not_found: "AUTH_ACCOUNT_NOT_FOUND",
  profile_not_found: "AUTH_ACCOUNT_NOT_FOUND",
  invalid_otp: "AUTH_INVALID_OTP",
  invalid_credentials: "AUTH_INVALID_CREDENTIALS",
  account_not_verified: "AUTH_ACCOUNT_NOT_VERIFIED",
  already_verified: "AUTH_ALREADY_VERIFIED",
  identifier_required: "AUTH_VALIDATION_FAILED",
  password_or_otp_required: "AUTH_VALIDATION_FAILED",
  weak_password: "AUTH_WEAK_PASSWORD",
  sms_api_key_invalid: "SMS_API_KEY_INVALID",
  sms_send_failed: "SMS_SEND_FAILED",
  sms_not_configured: "SMS_NOT_CONFIGURED",
  rate_limited: "AUTH_OTP_RATE_LIMITED",
  identity_error: "AUTH_SERVER_ERROR",
};

/** Orchard unreachable (orchardFetch returned status 0) — distinct UX code. */
export const BACKEND_UNAVAILABLE_ERROR = "AUTH_BACKEND_UNAVAILABLE";

/**
 * Map an upstream auth failure to the frontend i18n key. Orchard being
 * unreachable (status 0) gets its own concise "service unavailable" message
 * instead of the misleading generic "unexpected server error".
 */
export function mapOrchardStatusError(
  status: number,
  error?: string | null,
  fallback = "AUTH_SERVER_ERROR",
): string {
  if (status === 0) return BACKEND_UNAVAILABLE_ERROR;
  return mapAuthError(error, fallback);
}

export function mapAuthError(
  error?: string | null,
  fallback = "AUTH_SERVER_ERROR",
): string {
  if (!error) return fallback;
  return AUTH_ERROR_MAP[error] ?? fallback;
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/** Persist the Orchard token pair in httpOnly cookies. */
export async function saveAuthTokens(tokens: OrchardTokens): Promise<void> {
  const store = await cookies();

  let accessMaxAge = ACCESS_TTL_SECONDS;
  if (tokens.accessTokenExpiresAtUtc) {
    const expiresAt = new Date(tokens.accessTokenExpiresAtUtc).getTime();
    if (Number.isFinite(expiresAt)) {
      accessMaxAge = Math.max(60, Math.round((expiresAt - Date.now()) / 1000));
    }
  }

  store.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieBase,
    maxAge: accessMaxAge,
  });
  store.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieBase,
    maxAge: REFRESH_TTL_SECONDS,
  });
}

export async function clearAuthTokens(): Promise<void> {
  const store = await cookies();
  store.set(ACCESS_COOKIE, "", { ...cookieBase, maxAge: 0 });
  store.set(REFRESH_COOKIE, "", { ...cookieBase, maxAge: 0 });
}

function isJwtExpired(token: string): boolean {
  try {
    const payload = token.split(".")[1];
    if (!payload) return true;
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: number };
    if (!decoded.exp) return true;
    return decoded.exp * 1000 <= Date.now() + 30_000; // 30s skew
  } catch {
    return true;
  }
}

/**
 * Returns a valid Orchard access token, transparently refreshing (and
 * rotating) it through the refresh-token cookie when needed.
 */
export async function getValidAccessToken(): Promise<string | null> {
  const store = await cookies();
  const access = store.get(ACCESS_COOKIE)?.value;

  if (access && !isJwtExpired(access)) {
    return access;
  }

  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) return null;

  const { status, data } = await orchardFetch<OrchardTokens>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: refresh }),
  });

  if (status !== 200 || !data?.accessToken) {
    return null;
  }

  await saveAuthTokens({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken || refresh,
    accessTokenExpiresAtUtc: data.accessTokenExpiresAtUtc,
  });

  return data.accessToken;
}

/** Current Orchard user (JWT /auth/me) or null when not signed in. */
export async function getOrchardUser(): Promise<OrchardMe | null> {
  const token = await getValidAccessToken();
  if (!token) return null;

  const { status, data } = await orchardFetch<OrchardMe>("/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (status === 200 && data?.userId) {
    return data;
  }
  return null;
}

// ----- Clinic read helpers (server-side, cached per call) -----

/**
 * Orchard clinic item (audit §3): the backend DTO now carries trilingual
 * display fields, ordering metadata and the Published flag; …Fa values fall
 * back server-side to DisplayText / single-language fields for legacy items.
 */
export interface OrchardService {
  contentItemId: string;
  title: string;
  durationMinutes: number | null;
  price: number | null;
  shortDescription?: string;
  icon?: string;
  titleFa?: string | null;
  titleEn?: string | null;
  titleAr?: string | null;
  descFa?: string | null;
  descEn?: string | null;
  descAr?: string | null;
  order?: number | null;
  published?: boolean;
}

export interface OrchardDoctor {
  contentItemId: string;
  doctorUserId: string | null;
  fullName: string;
  specialty?: string;
  subSpecialty?: string;
  bio?: string;
  experienceYears?: number | null;
  pricePerVisit?: number | null;
  photoUrl?: string;
  nameFa?: string | null;
  nameEn?: string | null;
  nameAr?: string | null;
  specialtyFa?: string | null;
  specialtyEn?: string | null;
  specialtyAr?: string | null;
  bioFa?: string | null;
  bioEn?: string | null;
  bioAr?: string | null;
  order?: number | null;
  published?: boolean;
  /** Owner round §2B — doctor-detail page metadata (plain-JSON keys). */
  slug?: string | null;
  instagramUrl?: string | null;
  irimcUrl?: string | null;
  irimcNo?: string | null;
  irimcAddress?: string | null;
  phone?: string | null;
}

export async function getOrchardServices(): Promise<OrchardService[]> {
  const { status, data } = await orchardFetch<OrchardService[]>(
    "/clinic/services",
  );
  return status === 200 && Array.isArray(data) ? data : [];
}

/** Status-aware variant: lets callers distinguish "Orchard down" from "empty". */
export async function getOrchardServicesWithStatus(): Promise<{
  status: number;
  services: OrchardService[];
}> {
  const { status, data } = await orchardFetch<OrchardService[]>(
    "/clinic/services",
  );
  return {
    status,
    services: status === 200 && Array.isArray(data) ? data : [],
  };
}

export async function getOrchardDoctors(): Promise<OrchardDoctor[]> {
  const { status, data } = await orchardFetch<OrchardDoctor[]>("/clinic/doctors");
  return status === 200 && Array.isArray(data) ? data : [];
}

/** Status-aware variant: lets callers distinguish "Orchard down" from "empty". */
export async function getOrchardDoctorsWithStatus(): Promise<{
  status: number;
  doctors: OrchardDoctor[];
}> {
  const { status, data } = await orchardFetch<OrchardDoctor[]>("/clinic/doctors");
  return {
    status,
    doctors: status === 200 && Array.isArray(data) ? data : [],
  };
}

/** Stable ordering: explicit Order first (nulls last), ties keep upstream order. */
export function byClinicOrder<T extends { order?: number | null }>(a: T, b: T): number {
  const ao = a.order ?? Number.MAX_SAFE_INTEGER;
  const bo = b.order ?? Number.MAX_SAFE_INTEGER;
  return ao - bo;
}
