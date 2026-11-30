import { db } from "@/lib/db";
import { generateOtp } from "./crypto";

/**
 * OTP issuing/verification for Banafsheh.Identity.
 *
 * In the sandbox there is no SMS gateway, so when `SMS_PROVIDER` is not
 * configured the endpoints return the freshly issued code as `devCode`
 * to keep the flows testable. Configuring an SMS provider removes the
 * field from the responses without any other change.
 */

export const OTP_TTL_MINUTES = 3;
export const OTP_MAX_ATTEMPTS = 5;

export function devCodeEnabled(): boolean {
  return !process.env.SMS_PROVIDER;
}

export type OtpPurpose = "login" | "register";

/** Invalidate previous codes of the same purpose and issue a fresh one. */
export async function issueOtp(
  accountId: string,
  purpose: OtpPurpose
): Promise<{ code: string; expiresAt: Date }> {
  await db.authOtpCode.updateMany({
    where: { accountId, purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
  await db.authOtpCode.create({
    data: { accountId, purpose, code, expiresAt },
  });
  return { code, expiresAt };
}

export type OtpVerifyResult =
  | { ok: true }
  | { ok: false; error: "AUTH_NO_CODE" | "AUTH_CODE_EXPIRED" | "AUTH_CODE_LOCKED" | "AUTH_CODE_MISMATCH" };

/** Verify an OTP with expiry + attempt limiting; consumes it on success. */
export async function verifyOtp(
  accountId: string,
  purpose: OtpPurpose,
  code: string
): Promise<OtpVerifyResult> {
  const otp = await db.authOtpCode.findFirst({
    where: { accountId, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) return { ok: false, error: "AUTH_NO_CODE" };
  if (otp.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "AUTH_CODE_EXPIRED" };
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: "AUTH_CODE_LOCKED" };
  }
  if (otp.code !== code) {
    await db.authOtpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, error: "AUTH_CODE_MISMATCH" };
  }

  await db.authOtpCode.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() },
  });
  return { ok: true };
}
