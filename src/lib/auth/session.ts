import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { generateSessionToken } from "./crypto";

/**
 * Patient session management for Banafsheh.Identity.
 *
 * A lightweight opaque-token session stored in `AuthSession` and carried
 * by an httpOnly cookie. When the Banafsheh.Identity Orchard module is
 * deployed, swap this module for Orchard's identity endpoints — the
 * exported surface (getSessionUser / createSession / destroySession) is
 * designed to stay identical.
 */

export const SESSION_COOKIE = "bs_session";
export const SESSION_TTL_DAYS = 30;

export interface SessionUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  roles: string[];
}

function expiry(): Date {
  return new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

/** Create a session for an account and return the opaque token. */
export async function createSession(accountId: string): Promise<string> {
  const token = generateSessionToken();
  await db.authSession.create({
    data: { token, accountId, expiresAt: expiry() },
  });
  return token;
}

/**
 * Resolve the current session user from the request cookies.
 * Safe to call anywhere on the server (layouts, pages, route handlers).
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.authSession.findUnique({
    where: { token },
    include: { account: true },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() < Date.now()) {
    await db.authSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return {
    id: session.account.id,
    fullName: session.account.fullName,
    phone: session.account.phone,
    email: session.account.email,
    roles: ["Patient"],
  };
}

/** Destroy a session by token (used by logout). */
export async function destroySession(token: string): Promise<void> {
  await db.authSession
    .deleteMany({ where: { token } })
    .catch(() => undefined);
}

/** Cookie options shared by the auth route handlers. */
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
};
