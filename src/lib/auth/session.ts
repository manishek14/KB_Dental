import { getOrchardUser } from "@/lib/api/orchard-server";
// Single source of truth for the admin-role list, shared with client
// components (login redirect, fix 7) — re-exported here for compatibility.
import { ADMIN_ROLES, hasAdminRole } from "@/lib/auth/roles";

export { ADMIN_ROLES };

/**
 * Patient session for the Banafsheh frontend, backed by the REAL Orchard Core
 * backend. The JWT access/refresh pair lives in httpOnly cookies
 * (bs_access / bs_refresh) and is validated against Orchard on every call,
 * with transparent refresh-token rotation.
 */

export interface SessionUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  roles: string[];
}

/**
 * Orchard roles that grant access to the Next.js admin area.
 * Mirrors ClinicConstants.Roles + OrchardCoreConstants.Roles.Administrator.
 * (List itself lives in @/lib/auth/roles — client-safe — and is re-exported
 * above; see fix 7.)
 */
export function isAdminUser(user: SessionUser | null | undefined): boolean {
  if (!user) return false;
  return hasAdminRole(user.roles);
}

/**
 * Resolve the current session user and enforce a real manager role.
 * Returns null when the visitor is not signed in OR is not an admin —
 * both cases must be treated as "no access" (never fall back to a
 * patient-only session for admin surfaces).
 */
export async function requireAdminUser(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  return isAdminUser(user) ? user : null;
}

/**
 * Resolve the current session user from the Orchard backend.
 * Safe to call anywhere on the server (layouts, pages, route handlers).
 * Returns null when the visitor has no valid Orchard session.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const me = await getOrchardUser();
  if (!me) return null;

  return {
    id: me.userId,
    fullName: me.fullName || me.userName,
    phone: me.phoneNumber ?? "",
    email: me.email ?? null,
    roles: Array.isArray(me.roles) ? me.roles : [],
  };
}
