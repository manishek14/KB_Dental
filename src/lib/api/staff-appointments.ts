import "server-only";

import { orchardFetch } from "@/lib/api/orchard-server";
import { normalizePhoneInput } from "@/lib/validations/shared";

/**
 * Owner round §4 — staff-appointment access for the review flow.
 *
 * Self-contained client built on the orchard-server transport (the SAME
 * fetch path the auth login/OTP routes use, which works in EVERY production
 * route graph). The earlier implementation lived in src/lib/orchard.ts,
 * whose module instance the production build duplicated per route graph —
 * one duplicate's service login failed while the same code worked from the
 * diagnostic graph (observed live, 2026-12-22: deterministic 502 vs HTTP 200
 * on the identical deployment). This module carries no cross-module state,
 * reads env at CALL TIME, and performs a fresh service login per scan.
 *
 * "Completed visit" = Orchard status "Completed" ONLY
 * (Banafsheh.Shared ClinicConstants.AppointmentStatuses) — never
 * Pending/Confirmed/Cancelled/NoShow, per the owner's explicit definition.
 */

export interface StaffAppointment {
  appointmentId: string;
  status: string;
  patientPhone: string;
}

export type StaffAppointmentLookup =
  | { ok: true; appointment: StaffAppointment }
  | { ok: false; reason: "unreachable" | "missing" };

export type StaffScanResult =
  | { ok: true; appointmentId: string }
  // Owner round §7 — the failure reasons must let the caller DISTINGUISH:
  //   "unreachable" = transport outage / 5xx (downtime),
  //   "auth"        = the service account login was rejected or credentials
  //                   are missing (backend auth failure),
  //   "not-found"   = a well-formed backend answer with no matching record.
  | { ok: false; reason: "not-found" | "unreachable" | "auth" };

/** System.Text.Json emits camelCase through Orchard's serializer; PascalCase
 *  is read defensively so a naming-policy change cannot break eligibility. */
function appointmentField(
  item: Record<string, unknown>,
  camel: string,
  pascal: string
): string {
  const value = item[camel] ?? item[pascal];
  return typeof value === "string" ? value : "";
}

function toRecord(
  fallbackId: string,
  item: Record<string, unknown>
): StaffAppointment {
  return {
    appointmentId:
      appointmentField(item, "appointmentId", "AppointmentId") || fallbackId,
    status: appointmentField(item, "status", "Status"),
    patientPhone: appointmentField(item, "patientPhone", "PatientPhone"),
  };
}

interface ServiceLogin {
  ok: true;
  token: string;
}
interface ServiceLoginFailure {
  ok: false;
  // Owner round §7 — "auth" = rejected credentials / missing configuration
  // (its own failure class, distinct from transport downtime).
  reason: "auth" | "unreachable";
}

/** One fresh service-account login per scan (no shared cache: the loopback
 *  POST costs milliseconds and a per-call login cannot inherit a poisoned
 *  token from another route graph). */
async function serviceLogin(): Promise<ServiceLogin | ServiceLoginFailure> {
  const identifier = process.env.ORCHARD_ADMIN_IDENTIFIER ?? "";
  const password = process.env.ORCHARD_ADMIN_PASSWORD ?? "";
  // Owner round §7 — missing server credentials are an AUTH configuration
  // failure, not a downtime signal.
  if (!identifier || !password) return { ok: false, reason: "auth" };

  const { status, data } = await orchardFetch<{
    tokens?: { accessToken?: string };
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
  const token = status === 200 ? data?.tokens?.accessToken : undefined;
  if (token) return { ok: true, token };
  // status 0 = transport outage (downtime); 401/403 = rejected credentials
  // (auth); any other non-200 = backend malfunction (treated as downtime).
  if (status === 401 || status === 403) return { ok: false, reason: "auth" };
  return { ok: false, reason: "unreachable" };
}

/** Staff-guarded GET /api/appointments/{id} (owner or clinic staff only).
 *  reason "missing" = Orchard answered 404; "unreachable" = transport or
 *  auth failure — callers must not read an outage as "not eligible". */
export async function getStaffAppointment(
  appointmentId: string
): Promise<StaffAppointmentLookup> {
  const login = await serviceLogin();
  if (!login.ok) return { ok: false, reason: "unreachable" };

  const { status, data } = await orchardFetch<Record<string, unknown>>(
    `/appointments/${encodeURIComponent(appointmentId)}`,
    { headers: { Authorization: `Bearer ${login.token}` } }
  );
  if (status === 404) return { ok: false, reason: "missing" };
  if (status !== 200 || !data || typeof data !== "object") {
    return { ok: false, reason: "unreachable" };
  }
  return { ok: true, appointment: toRecord(appointmentId, data) };
}

/** Paged scan of COMPLETED appointments for a patient phone.
 *  Returns {ok:true, appointmentId} on the first matching completed visit,
 *  {ok:false, reason:"not-found"} when the phone has none, and
 *  {ok:false, reason:"unreachable"} when the backend cannot be reached —
 *  callers MUST NOT present a backend outage as "no visit history". */
export async function findCompletedVisitForPhone(
  phone: string
): Promise<StaffScanResult> {
  const login = await serviceLogin();
  // Owner round §7 — surface WHY the scan failed (auth vs unreachable);
  // "no-credentials" folds into "auth" (server-side configuration).
  if (!login.ok) {
    return { ok: false, reason: login.reason === "unreachable" ? "unreachable" : "auth" };
  }

  // Clinic-scale bound: 20 pages x 100 = the first 2000 completed visits.
  // A dental clinic does not approach this; the cap keeps a hostile caller
  // from turning the eligibility probe into an unbounded backend scan.
  const MAX_PAGES = 20;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { status, data } = await orchardFetch<{
      items?: Array<Record<string, unknown>>;
      total?: number;
    }>(`/appointments/all?status=Completed&pageSize=100&page=${page}`, {
      headers: { Authorization: `Bearer ${login.token}` },
    });
    if (status !== 200 || !data || typeof data !== "object") {
      if (status === 401 || status === 403) {
        return { ok: false, reason: "auth" };
      }
      return { ok: false, reason: "unreachable" };
    }
    const items = Array.isArray(data.items) ? data.items : [];
    for (const item of items) {
      const record = toRecord("", item);
      if (normalizePhoneInput(record.patientPhone) === phone) {
        return {
          ok: true,
          appointmentId:
            record.appointmentId || String(item.appointmentId ?? ""),
        };
      }
    }
    const total = typeof data.total === "number" ? data.total : items.length;
    if (items.length === 0 || page * 100 >= total) break;
  }
  return { ok: false, reason: "not-found" };
}
