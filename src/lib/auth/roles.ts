/**
 * Client-safe role helpers (no server-only imports — usable from client
 * components as well as layouts/route handlers).
 *
 * Orchard roles that grant access to the Next.js admin area. Mirrors
 * ClinicConstants.Roles + OrchardCoreConstants.Roles.Administrator.
 */
export const ADMIN_ROLES = [
  "Administrator",
  "SuperAdmin",
  "Admin",
  "ContentManager",
] as const;

export function hasAdminRole(roles: unknown): boolean {
  if (!Array.isArray(roles)) return false;
  return roles.some((role) => (ADMIN_ROLES as readonly string[]).includes(role));
}
