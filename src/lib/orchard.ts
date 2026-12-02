/**
 * Server-side client for the REAL Orchard Core backend (Banafsheh.Web, .NET 8).
 * The Orchard backend runs on port 3005 with the /orchard path base and exposes
 * the Banafsheh REST APIs under /orchard/api/....
 *
 * This is the single source of truth for backend data. The fake
 * "Orchard Core" label is gone: every backend value shown in the admin
 * dashboard is fetched live from these REST endpoints.
 */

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
