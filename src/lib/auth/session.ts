export interface SessionUser {
  id: string;
  fullName: string;
  phone: string;
  roles: string[];
}

/**
 * Placeholder session accessor for the patient/admin areas.
 * TODO: Wire to NextAuth.js (credentials provider) once the
 * Banafsheh.Identity Orchard module exposes its auth endpoints.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  return null;
}
