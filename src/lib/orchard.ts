/**
 * Server-side client for the REAL Orchard Core backend (Banafsheh.Web, .NET 8).
 * The Orchard backend runs on port 3005 with the /orchard path base and exposes
 * the Banafsheh REST APIs under /orchard/api/....
 *
 * This is the single source of truth for backend data. The fake
 * "Orchard Core" label is gone: every backend value shown in the admin
 * dashboard is fetched live from these REST endpoints.
 *
 * Audit §3: also hosts the ManageClinic admin client (list/create/update/
 * delete for clinic services and doctors) used by the /api/admin/clinic/*
 * proxy routes so the admin panel and the booking form read and write the
 * SAME backend data.
 */

import type {
  OrchardDoctor,
  OrchardService,
} from "@/lib/api/orchard-server";

const ORCHARD_BASE =
  process.env.ORCHARD_BASE_URL ?? "http://127.0.0.1:3005/orchard";

/**
 * Service-account credentials for the Next.js -> Orchard admin data calls.
 * MANDATORY environment variables — no source-code fallback (the previous
 * hardcoded password was leaked in a public repository and must be treated
 * as compromised; it was rotated and now lives only in the environment).
 * Provide ORCHARD_ADMIN_IDENTIFIER + ORCHARD_ADMIN_PASSWORD in .env
 * (local) / platform environment (deploy) or the admin dashboard will
 * report "disconnected" rather than silently using leaked defaults.
 */
const ORCHARD_ADMIN_IDENTIFIER = process.env.ORCHARD_ADMIN_IDENTIFIER ?? "";
const ORCHARD_ADMIN_PASSWORD = process.env.ORCHARD_ADMIN_PASSWORD ?? "";

const ORCHARD_VERSION = "2.1.0 (.NET 8)";

interface OrchardToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: OrchardToken | null = null;
let inFlightLogin: Promise<OrchardToken | null> | null = null;

async function login(): Promise<OrchardToken | null> {
  // Credentials are mandatory; never attempt an anonymous/partial login.
  if (!ORCHARD_ADMIN_IDENTIFIER || !ORCHARD_ADMIN_PASSWORD) return null;

  if (cachedToken && cachedToken.expiresAtMs > Date.now() + 60_000) {
    return cachedToken;
  }

  if (!inFlightLogin) {
    inFlightLogin = (async () => {
      try {
        const response = await fetch(`${ORCHARD_BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: ORCHARD_ADMIN_IDENTIFIER,
            password: ORCHARD_ADMIN_PASSWORD,
          }),
          cache: "no-store",
        });
        if (!response.ok) return null;
        const data = (await response.json()) as {
          tokens?: { accessToken?: string; accessTokenExpiresAtUtc?: string };
        };
        const accessToken = data.tokens?.accessToken;
        if (!accessToken) return null;
        const expiresAtMs = data.tokens?.accessTokenExpiresAtUtc
          ? new Date(data.tokens.accessTokenExpiresAtUtc).getTime()
          : Date.now() + 90 * 60_000;
        cachedToken = { accessToken, expiresAtMs };
        return cachedToken;
      } catch {
        return null;
      } finally {
        inFlightLogin = null;
      }
    })();
  }

  return inFlightLogin;
}

async function orchardGet<T>(
  path: string,
  token?: string | null,
): Promise<T | null> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${ORCHARD_BASE}${path}`, {
      headers,
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export interface OrchardSummary {
  connected: boolean;
  version: string;
  services: number;
  doctors: number;
  appointmentsTotal: number;
  appointmentsPending: number;
  ticketsOpen: number;
  invoicesUnpaid: number;
}

interface AppointmentListResponse {
  items: Array<{ appointmentId: string; status: string }>;
  total: number;
}

// ---------------------------------------------------------------------------
// Admin (ManageClinic) client — audit §3 single-source-of-truth.
// The Next.js admin panel reaches Orchard through /api/admin/clinic/* proxy
// routes; those routes call the helpers below. Every call carries the
// service-account JWT and Orchard enforces ManageClinic server-side.
// ---------------------------------------------------------------------------

export interface OrchardMutationResult<T> {
  status: number;
  data: T | null;
  /** Upstream error code from the Orchard error contract, when present. */
  error?: string | null;
}

export interface OrchardLinkableUser {
  userId: string;
  userName: string;
  email: string | null;
  /**
   * Owner round §13 — account phone for the admin messaging center's SMS
   * recipient picker (backend LinkableUserDto carries it since this round).
   * Older backends without the field degrade to null (recipients without a
   * phone are simply not SMS-targetable).
   */
  phoneNumber?: string | null;
}

/**
 * Orchard accounts that may be linked to a Doctor content item
 * (ManageClinic-guarded). Used by the admin doctor form's account picker so
 * operators choose a REAL account instead of typing a raw LinkedUserId, and
 * by the migration script to validate its --doctor-user-map entries.
 */
export async function getOrchardLinkableUsers(): Promise<OrchardLinkableUser[]> {
  const token = await login();
  if (!token) return [];

  const data = await orchardGet<OrchardLinkableUser[]>(
    "/api/clinic/admin/users/linkable",
    token.accessToken,
  );
  return Array.isArray(data) ? data : [];
}

async function orchardSend<T>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<OrchardMutationResult<T>> {
  const token = await login();
  if (!token) {
    return { status: 401, data: null, error: "no_service_account" };
  }

  try {
    const response = await fetch(`${ORCHARD_BASE}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token.accessToken}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });

    const isJson = (response.headers.get("content-type") ?? "").includes(
      "application/json",
    );
    const data = isJson
      ? ((await response.json().catch(() => null)) as T)
      : null;
    const error =
      data && typeof data === "object" && "error" in (data as Record<string, unknown>)
        ? String((data as Record<string, unknown>).error ?? "")
        : null;

    return { status: response.status, data, error };
  } catch {
    return { status: 0, data: null, error: "transport_failed" };
  }
}

async function orchardAuthGet<T>(path: string): Promise<{
  status: number;
  data: T | null;
}> {
  const token = await login();
  if (!token) return { status: 401, data: null };

  try {
    const response = await fetch(`${ORCHARD_BASE}${path}`, {
      headers: { Authorization: `Bearer ${token.accessToken}` },
      cache: "no-store",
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

/**
 * Admin services list INCLUDING drafts/unpublished items
 * (Orchard GET api/clinic/admin/services, ManageClinic).
 * Status-aware: status 0/401/403/5xx means "cannot list", never "empty".
 */
export async function getOrchardAdminServices(): Promise<{
  status: number;
  services: OrchardService[];
}> {
  const { status, data } = await orchardAuthGet<OrchardService[]>(
    "/api/clinic/admin/services",
  );
  return {
    status,
    services: status === 200 && Array.isArray(data) ? data : [],
  };
}

/**
 * Admin doctors list INCLUDING drafts and the linked-account state
 * (Orchard GET api/clinic/admin/doctors, ManageClinic).
 */
export async function getOrchardAdminDoctors(): Promise<{
  status: number;
  doctors: OrchardDoctor[];
}> {
  const { status, data } = await orchardAuthGet<OrchardDoctor[]>(
    "/api/clinic/admin/doctors",
  );
  return {
    status,
    doctors: status === 200 && Array.isArray(data) ? data : [],
  };
}

/** Weekly working hours of a linked doctor account (Orchard Clinic API). */
export async function getOrchardDoctorWorkingHours(
  doctorUserId: string,
): Promise<{
  status: number;
  hours: Array<{
    dayOfWeek: number;
    startMinutes: number;
    endMinutes: number;
    isEnabled: boolean;
  }>;
}> {
  const { status, data } = await orchardAuthGet<
    Array<{
      dayOfWeek: number;
      startMinutes: number;
      endMinutes: number;
      isEnabled: boolean;
    }>
  >(`/api/clinic/doctors/${encodeURIComponent(doctorUserId)}/working-hours`);
  return {
    status,
    hours: status === 200 && Array.isArray(data) ? data : [],
  };
}

export const orchardAdmin = {
  createService: (body: unknown) =>
    orchardSend<OrchardService>("POST", "/api/clinic/services", body),
  updateService: (id: string, body: unknown) =>
    orchardSend<OrchardService>("PUT", `/api/clinic/services/${encodeURIComponent(id)}`, body),
  deleteService: (id: string) =>
    orchardSend<{ ok?: boolean }>("DELETE", `/api/clinic/services/${encodeURIComponent(id)}`),
  createDoctor: (body: unknown) =>
    orchardSend<OrchardDoctor>("POST", "/api/clinic/doctors", body),
  updateDoctor: (id: string, body: unknown) =>
    orchardSend<OrchardDoctor>("PUT", `/api/clinic/doctors/${encodeURIComponent(id)}`, body),
  deleteDoctor: (id: string) =>
    orchardSend<{ ok?: boolean }>("DELETE", `/api/clinic/doctors/${encodeURIComponent(id)}`),
};

export async function getOrchardSummary(): Promise<OrchardSummary> {
  const empty: OrchardSummary = {
    connected: false,
    version: ORCHARD_VERSION,
    services: 0,
    doctors: 0,
    appointmentsTotal: 0,
    appointmentsPending: 0,
    ticketsOpen: 0,
    invoicesUnpaid: 0,
  };

  const token = await login();
  if (!token) return empty;

  const [services, doctors, appointments, pending, tickets, invoices] =
    await Promise.all([
      orchardGet<Array<unknown>>("/api/clinic/services", token.accessToken),
      orchardGet<Array<unknown>>("/api/clinic/doctors", token.accessToken),
      orchardGet<AppointmentListResponse>(
        "/api/appointments/all?page=1&pageSize=1",
        token.accessToken,
      ),
      orchardGet<AppointmentListResponse>(
        "/api/appointments/all?status=Pending&page=1&pageSize=1",
        token.accessToken,
      ),
      orchardGet<Array<{ status?: string }>>(
        "/api/support/admin/tickets?page=1&pageSize=100",
        token.accessToken,
      ),
      orchardGet<Array<{ status?: string }>>(
        "/api/payments/admin/invoices?page=1&pageSize=100",
        token.accessToken,
      ),
    ]);

  // The authenticated services call doubles as the health check: only a real,
  // authorized response from Orchard proves the backend is alive.
  const connected = Array.isArray(services);
  if (!connected) return empty;

  const ticketsArray = Array.isArray(tickets) ? tickets : [];
  const invoicesArray = Array.isArray(invoices) ? invoices : [];

  return {
    connected: true,
    version: ORCHARD_VERSION,
    services: services.length,
    doctors: Array.isArray(doctors) ? doctors.length : 0,
    appointmentsTotal: appointments?.total ?? 0,
    appointmentsPending: pending?.total ?? 0,
    ticketsOpen: ticketsArray.filter(
      (t) => t.status === "Open" || t.status === "InProgress",
    ).length,
    invoicesUnpaid: invoicesArray.filter(
      (i) => i.status === "Unpaid" || i.status === "Pending",
    ).length,
  };
}
