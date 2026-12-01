import { getOrchardUser } from "@/lib/api/orchard-server";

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
