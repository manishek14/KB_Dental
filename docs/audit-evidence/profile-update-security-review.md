# Security Review — `profile.update` (audit P1-7)

Scope: `src/app/api/panel/route.ts` (`profile.update` case), the Orchard-side
`PUT /api/auth/me` (`Banafsheh.Identity`), the client (`profile-view.tsx`) and
the identity/session plumbing. Reviewed against branch
`audit/p0-p2-remediation` @ `10fed51` (tree `c048837`, same as PR #6 head).
All line references are to that tree.

## 1. Update ordering — Orchard vs Prisma

Flow (verified in code):

1. `getValidAccessToken()` — Orchard JWT from httpOnly cookies, transparent
   refresh rotation (`src/lib/api/orchard-server.ts`).
2. **Orchard first**: `PUT /api/auth/me` with `{fullName, email}` — the single
   source of truth. Non-200 → error mapped, **no local write happened yet**.
3. **Prisma is NOT written by `profile.update` at all.** The local
   `PanelPatient` row keeps only clinic-side extras (`nationalId`,
   `birthDate`, `loyaltyPoints`). Identity fields are re-read from Orchard on
   every GET (`getSessionUser()` → Orchard `/auth/me` — no cached session
   snapshot, `src/lib/auth/session.ts`).

Verdict: **single-writer design.** There is no second store to keep
transactionally consistent for identity fields, therefore:

## 2. Rollback behaviour on sync failure

- Orchard fails (network status 0, 4xx, 5xx) → route returns 400/502 with the
  mapped error key → **zero Prisma writes** → nothing to roll back. Fail-safe
  by construction (no compensating-transaction window).
- Orchard succeeds → next `GET /api/panel` reflects the new identity because
  the panel profile is built from `user.fullName/phone/email` (Orchard) with
  the Prisma row only as fallback for extras.
- No code path writes Prisma first and Orchard second, so the classic
  "local commit succeeded, sync failed, rollback?" scenario **cannot occur**.

## 3. Orchard-side partial-failure window (real finding, low severity)

`AuthService.UpdateProfileAsync` (backend …/Services/AuthService.cs, PUT
handler):

1. `FindByEmailAsync` uniqueness check → `SetEmailAsync(user, email)`
   (**commits to the Orchard user store immediately**), then
2. `profile.Email = email` … `SaveAsync` + `SaveChangesAsync` (YesSql).

If the process dies or `SaveChangesAsync` throws **between** the two steps,
the account email is updated but `PatientProfileRecord.Email` stays stale;
the API answers 500 (Next maps to `PANEL_ACTION_FAILED`) while the change
actually persisted. There is no compensating revert.

- Severity: **Low** (window is a single DB write; GET /auth/me merges user +
  profile so the panel shows the user-store value, i.e. the NEW email).
- Recommended follow-up (P2, not blocking): wrap the two writes in a
  try/catch that reverts `SetEmailAsync` on profile-save failure, or persist
  the profile first and treat the email change as the last step.

## 4. Authorization / IDOR

- No `id` parameter exists; the target is always the JWT's own user
  (`GetUserAsync(principal)`). Cross-patient writes are impossible by design.
- `settings.update` / `message.read` / `invoice.pay` remain scoped to the
  phone/orchardUserId-resolved owner (`resolveOwner`), with first-touch
  claiming persisted (`orchardUserId` backfill) so a second account with the
  same phone cannot hijack the row.

## 5. Input validation (defense in depth)

| Layer | fullName | email |
|---|---|---|
| Next zod | `trim().min(2).max(120)` | `trim().email().max(160)` |
| Orchard | non-empty, trimmed | `PhoneNormalizer.IsEmail`, `email_taken` uniqueness (self-owned allowed) |

Errors map 1:1 to typed frontend keys (`PROFILE_INVALID_EMAIL`,
`PROFILE_EMAIL_TAKEN`, `PROFILE_PHONE_TAKEN`, `PROFILE_NOT_FOUND`,
`PANEL_ACTION_FAILED`); transport failure (status 0) → 502, fail-closed.

Minor (Low): Orchard's `UpdateMe` returns 400 for *every* failure including
`unauthorized` and `profile_not_found`; `unauthorized` should be 401. Next
handles it, but the API contract is imprecise.

Minor (Accepted): `PROFILE_EMAIL_TAKEN` reveals email existence to an
authenticated patient only — standard UX tradeoff, no anonymous enumeration.

## 6. Related OTP/SMS hardening verified in the same pass (P1-5/P1-6)

- `SmsSenderSelector` (Services/SmsSenders.cs): `Kavenegar` configured → real
  provider (throws on failure, never logs the message body); Development
  fallback → `LoggingSmsSender` (body suppressed); **Production without a
  provider → `UnconfiguredSmsSender` throws `sms_not_configured`** — a test
  OTP can never be silently simulated in production.
- `OtpService.IssueAsync` gates `DebugCode` on `environment.IsDevelopment()`;
  codes are stored hashed (SHA-256 + signing secret), 5-minute expiry, 5
  attempt cap, previous codes invalidated per issue.
- **Fix shipped with this review** (`src/app/api/auth/otp/send/route.ts`):
  the Next relay forwarded upstream `debugCode` as `devCode`
  **unconditionally**. If a production backend were misconfigured with
  `ASPNETCORE_ENVIRONMENT=Development`, the leak would have passed through
  the relay. The forward is now additionally gated on
  `process.env.NODE_ENV === "development"` — a test OTP can no longer reach
  a browser from this route even with a misconfigured backend.

## 7. Conclusion

- Ordering: **PASS** (Orchard-first, Prisma read-only for identity).
- Rollback: **PASS by design** (no local write before Orchard confirms).
- Orchard partial-failure window: documented, **Low**, follow-up suggested.
- OTP test-code leakage: **1 defense-in-depth gap fixed** in this branch;
  backend gating verified.
