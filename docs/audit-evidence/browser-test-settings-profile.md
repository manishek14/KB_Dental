# Browser Test Evidence — `settings.update` + `profile.update` (2026-12-14)

Environment: real Chromium (agent-browser) against the audit branch code
(`747abcb` tree) served by `next dev -p 3010` from `/home/z/audit-wt`,
real Orchard Core on `127.0.0.1:3005` (`ASPNETCORE_ENVIRONMENT=Development`,
`LoggingSmsSender` — the sanctioned sandbox dev path), real SQLite
(`db/custom.db`, seeded demo patient). No mocks, no bypassed auth: login ran
the real Orchard OTP flow (dev-only code banner, per OtpService
`environment.IsDevelopment()` gating).

Test session: patient `09123456789` (IdentitySeeder demo account), login via
identifier step -> OTP step -> 6-digit dev code -> `/fa/dashboard`.

## Test A — `settings.update`  PASS

| Step | Result |
|---|---|
| Initial state | switch "یادآوری پیامکی نوبت" = `true` (DB `PanelSettings.smsReminder=1`) |
| Toggle off | UI switch -> `false`, optimistic override |
| Network | `POST /api/panel` -> **200** (+ follow-up `GET /api/panel` -> 200) |
| DB | `PanelSettings` row -> `smsReminder=0` (SQLite verified via direct query) |
| Persistence | full reload -> settings view switch still `false` |
| Screenshot | `screens/browser-test-settings-sms-off.png` |

## Test B — `profile.update`  PASS

| Step | Result |
|---|---|
| Initial | fullName «سارا محمدی‌راد» (Orchard SoT wins over Prisma «سارا محمدی»), email `sara.mohammadi@banafsheh.ir` |
| Edit + save | fullName -> «سارا محمدی‌راد کاشانی», email -> `sara.kashani@banafsheh.ir` |
| Network | `POST /api/panel` (`profile.update`) -> **200**; success toast only after backend confirm |
| Orchard SoT | direct `GET :3005/orchard/api/auth/me` with the session JWT -> **new** fullName + email |
| Prisma | `PanelPatient` row **unchanged** (`سارا محمدی` / `sara.mohammadi@example.com`) — identity fields are Orchard-only by design |
| Persistence | full reload -> profile view shows the new values (re-read from Orchard each GET) |
| Screenshot | `screens/browser-test-profile-after-reload.png` |

## Negative tests

| Case | Response |
|---|---|
| `profile.update` with `email: "not-an-email"` | `400 {"ok":false,"error":"INVALID_ACTION"}` (Next zod) |
| Ownership | demo row claimed on first GET: `PanelPatient.orchardUserId = 4kt5jzftx13ffzys1z65x1dbcv` (persisted claim) |

## Notes

- The OTP dev code is displayed in the UI **only** in Development
  (`otpInfo?.devCode` alert); with commit `747abcb` the Next relay additionally
  refuses to forward upstream `debugCode` when `NODE_ENV !== "development"`.
- Testing was done against `http://localhost:3010`; the same flow over
  `127.0.0.1` is blocked by Next.js dev `allowedDevOrigins` cross-origin
  protection (dev-resource hardening, unrelated to app logic).
- The panel navigation also verified live Orchard integration elsewhere
  (appointments tab shows the "پیام‌ها ۲" unread counter from the demo store;
  dashboard renders real Orchard-driven clinic data).
