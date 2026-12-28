# Production Runbook — Banafsheh Dental Clinic

Operational manual for taking this deployment live. Every command here is
intended for the DEPLOY HOST (or an approved staging host), never for the
public production database without explicit user approval.

Companion docs: `docs/ARCHITECTURE.md`, `docs/API.md`.

---

## 1. Environment variable matrix

Legend: **M** = mandatory, **O** = optional, **C** = needs user confirmation.

### Next.js frontend

| Variable | Status | Notes |
|---|---|---|
| `DATABASE_URL` | **M** | Prisma SQLite path, e.g. `file:./db/custom.db` (container volume in Docker). |
| `ORCHARD_ADMIN_IDENTIFIER` | **M** | Service account the Next server uses for admin content operations. Previous credentials were leaked publicly and rotated — set the NEW values here. |
| `ORCHARD_ADMIN_PASSWORD` | **M** | Password of the same service account (never commit). |
| `ORCHARD_BASE_URL` | O | Default `http://127.0.0.1:3005/orchard`. Override only when the backend runs elsewhere. |
| `PAYMENTS_SANDBOX` | O | Invoice "pay" simulation. Leave unset in production until a real gateway exists. |
| `NEXT_PUBLIC_API_BASE_URL` | O | Default `/api` (same-origin proxy). Leave unset. |
| `NODE_ENV` | **M** | `production` (set by `npm start` / start.sh automatically). |

### Orchard backend (.NET)

| Variable | Status | Notes |
|---|---|---|
| `Banafsheh__Jwt__SigningKey` | **M** | ≥32 bytes for HMAC-SHA256; generate with `openssl rand -hex 64`. Backend REFUSES TO BOOT without it in Production (guard in `BanafshehJwtOptions.GetSigningKey`). `start.sh` prints a readable diagnostic when unset. |
| `ASPNETCORE_URLS` | **M** | `http://127.0.0.1:3005` (set by start.sh). |
| `ASPNETCORE_ENVIRONMENT` / `DOTNET_ENVIRONMENT` | **M** | `Production` (set by start.sh). Enables the demo-seed guard OFF state and disables OTP debug codes. |
| `OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword` | **C** | Fresh deployments only (empty App_Data). Must satisfy Orchard's default policy: ≥1 digit AND ≥1 non-alphanumeric char, min length. **A failing AutoSetup leaves a half-initialized database** — see Recovery below. |
| `OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminUsername` | C | Default `admin` (from appsettings.json). |
| `OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminEmail` | C | Default `admin@banafshehdentalclinic.ir`. |
| `Banafsheh__Seeding__DoctorUserPassword` | O | Known password for seeded doctor accounts; unset → random (not logged). Doctor accounts are REQUIRED for bookable doctors. |
| `Banafsheh__Seeding__DemoPatientPassword` | O | Only relevant when demo data is enabled. |
| `Banafsheh__Seeding__DemoData` | O | `true`/`false`. Default: ON in Development, OFF in Production. |
| `Banafsheh__PathBase` | O | Default `/orchard` (appsettings.json). Do not change unless the gateway changes. |
| `Banafsheh__Jwt__Issuer` / `Audience` / `AccessTokenMinutes` / `RefreshTokenDays` | O | Defaults `Banafsheh.Orchard` / `Banafsheh.Client` / 2h / 14d. |

**Rotation note:** the service-account password (Next → Orchard admin calls)
and every seeded-account password that was ever committed publicly MUST be
rotated on the deploy host (see §4 Credential rotation runbook).

### Clinic content source of truth (audit §3)

Services and doctors live ONLY in Orchard (Banafsheh.Clinic content items).
The admin panel's services/doctors pages, the dashboard counters, the public
/services and /doctors pages, the home sections and the booking form all read
the same Orchard content. The legacy Prisma tables (`ContentService` /
`ContentDoctor`) are no longer written and are kept read-only for reference —
do NOT recreate clinic content there.

Migrating legacy rows into Orchard (non-destructive, idempotent, skips items
that already exist by Persian title; never deletes anything):

```bash
DATABASE_URL="file:./db/custom.db" node scripts/sync-content-to-orchard.mjs --dry-run
# review the plan, then run without --dry-run
DATABASE_URL="file:./db/custom.db" node scripts/sync-content-to-orchard.mjs
```

Afterwards, link each doctor's Orchard account in the admin panel
(doctors → edit → Linked Orchard user id) to make them bookable, and manage
weekly working hours via the Orchard admin API
(`PUT /api/clinic/doctors/{doctorUserId}/working-hours`).

### First-boot sequence (fresh deploy)

1. Operator sets `OrchardCore__…AdminPassword` (policy-compliant!) and
   `Banafsheh__Jwt__SigningKey`.
2. First request to `/orchard/…` triggers AutoSetup → SQLite DB + Banafsheh.Setup recipe.
3. Shell activation seeds: services, doctors (dr.negar / dr.amir linked with
   working hours; two unlinked doctors as directory placeholders), weekly schedules.
4. **Verify seeding succeeded** — check the log for
   `Could not seed doctor account` (a warning here means password-policy
   failure or seeding skip; see Recovery below).

### Recovery: failed AutoSetup / failed seeding

- **AutoSetup failed with password-policy error:** the attempt may leave a
  half-initialized SQLite database; later retries then fail with
  *"database, table prefix and schema are already in use"*. Fix: stop the
  backend, **move `App_Data/` aside (do not delete)**, set a
  policy-compliant password, start again. Report the moved directory to the
  user before discarding anything.
- **Doctors exist but are unlinked (`doctorUserId: null`):** the content
  seeder skips when doctor content items already exist (`hasDoctors` check),
  so a partially-failed seeding does NOT self-heal. Fix options:
  1. Orchard Admin → Content → open each doctor → set **LinkedUser** to the
     matching user account (dr.negar / dr.amir), or
  2. stop backend, move `App_Data/` aside for a clean re-setup (data loss:
     all Orchard content), or
  3. re-run with `Banafsheh__Seeding__DoctorUserPassword` set, delete the two
     placeholder doctor items via Admin, restart (seeder recreates them linked).
- **Check after every fix:** `GET /orchard/api/clinic/doctors` — at least one
  doctor must return a non-null `doctorUserId`, otherwise nothing is bookable.

---

## 2. Database safety

### Migrations (Task 0 — Drizzle, replacing Prisma db push)

The data layer is Drizzle + `@libsql/client` against the SAME SQLite file
(`db/custom.db`). Schema changes ship as versioned, ADDITIVE SQL migrations
under `drizzle/` with a journal (`drizzle/meta/_journal.json`).

- **On every boot** (dev server and standalone start) `src/instrumentation.ts`
  runs `migrateDbOnBoot()` — applies ONLY pending migrations, tracked in the
  `__drizzle_migrations` table. Second boot = no-op. The database is NEVER
  recreated, reset or wiped by the pipeline.
- **Safe local command:** `pnpm run db:migrate` =
  `scripts/db-backup.mjs` (snapshot) → `scripts/db-migrate.mjs` (apply pending).
- **Check without applying:** `pnpm run db:migrate:check`.
- **Authoring a new migration:** edit `src/db/schema.ts`, then
  `pnpm run db:generate` (drizzle-kit) → review the generated SQL (must be
  additive: CREATE ... IF NOT EXISTS / ADD COLUMN; no DROP/DELETE) → commit.
- Prisma's destructive `db push` path was REMOVED on purpose (`db:push`,
  `db:push:force`, `db:reset` are gone from package.json). See MIGRATION.md
  for the full rationale and rollback notes.

### Git exclusion of databases

Verified and enforced by `.gitignore`:
- `/db/*.db`, `*.db-shm`, `*.db-wal` — SQLite runtime DB excluded.
- `backend/.gitignore`: `App_Data/`, `*.db` excluded; `publish-production/App_Data/**/*.db`,
  `logs/`, `-shm/-wal` explicitly excluded; `publish-production/` is NOT
  tracked in HEAD (0 files — verified during Phase 14/15).
- `/backups/` excluded.

### Backup procedure (deploy host)

```bash
# Online, consistent with WAL (uses the SQLite backup API via python3):
pnpm run db:backup                                  # Prisma DB → backups/db/custom-<ts>.db
bash backend/src/Banafsheh.Web/App_Data/backup-orchard.sh   # if present on the host; otherwise:
```

Orchard SQLite (tenant data, e.g. `App_Data/banafsheh.db`):

```bash
python3 - <<'PY'
import sqlite3
src = sqlite3.connect('backend/src/Banafsheh.Web/App_Data/banafsheh.db')
dst = sqlite3.connect('backups/orchard-$(date +%Y%m%d-%H%M%S).db'.replace('$(date +%Y%m%d-%H%M%S)','PLACEHOLDER'))
PY
```

Simpler form (recommended):

```bash
STAMP=$(date +%Y%m%d-%H%M%S)
python3 -c "
import sqlite3
s=sqlite3.connect('backend/src/Banafsheh.Web/App_Data/banafsheh.db')
d=sqlite3.connect('backups/orchard-$STAMP.db')
with d: s.backup(d)
"
```

Backup schedule recommendation: nightly (`cron`) + manual before every deploy
or schema change. Retain ≥7 days. File permissions `600`.

### Restore procedure

1. **Stop** the Next.js app (and Orchard backend when restoring Orchard DB).
2. Copy the backup over the live file: `cp backups/db/custom-<ts>.db db/custom.db`.
3. Remove stale journal files if present: `rm -f db/custom.db-wal db/custom.db-shm`.
4. `chmod 600 db/custom.db` (own them by the service user).
5. Start the app; verify with a read-only probe (home page renders, patient
   login works, doctor list non-empty).
6. If the backup predates a schema change, run `pnpm run db:migrate`
   (auto-backup + apply pending Drizzle migrations) to migrate it forward.

---

## 3. Authentication & SMS

### OTP path (end-to-end, verified in Phase 16 smoke tests)

1. Browser → `POST /api/auth/otp/send` (Next.js API route).
2. Next rate-limits (per-phone cooldown 1/min, quota 5/10min, per-IP 20/10min;
   anti-enumeration normalization) → proxies to Orchard
   `POST /orchard/api/auth/otp/send`.
3. **Orchard now applies the SAME limits itself** (`OtpSendRateLimiter`,
   Phase 16) and normalizes existence-revealing errors to a generic
   success-shaped response — direct backend calls through the public gateway
   can no longer bomb SMS or enumerate accounts. 429 + `Retry-After`.
4. OTP codes: 6 digits, SHA-256-hashed with the signing secret, 5-minute TTL,
   5 attempts max, single-use; `debugCode` returned ONLY when
   `ASPNETCORE_ENVIRONMENT=Development`.
5. Verify: `POST /api/auth/login` `{identifier, otpCode}` → JWT pair →
   httpOnly cookies (`bs_access` 2h, `bs_refresh` 14d, rotated on refresh,
   revoked on logout — verified).

### SMS provider — recommended option (BLOCKED: needs user API key)

`ISmsSender` is the single seam (`Banafsheh.Identity/Services/OtpService.cs`).
Current implementation: `LoggingSmsSender` (dev only — logs destination only,
never the code). Recommendation:

- **Provider: Kavenegar** (kavenegar.com) — de-facto standard for Iranian
  OTP SMS, REST API, per-line sender numbers, reasonable pricing. Alternative:
  SMS.ir (farazsms) or Ghasedak. Choose Kavenegar unless the clinic already
  has an account elsewhere.
- Integration shape (when the API key is provided):
  ```csharp
  public class KavenegarSmsSender : ISmsSender
  {
      // config: Banafsheh__Sms__Provider=kavenegar, Banafsheh__Sms__ApiKey,
      //         Banafsheh__Sms__SenderLine
      // POST https://api.kavenegar.com/v1/{apiKey}/sms/send.json
      //   receptor={phone}&message={message}&sender={senderLine}
      // Log ONLY the receptor hash + HTTP status, never the message body.
      // Retry once on transient failures; surface provider errors as logs,
      // never as OTP API errors (enumeration safety).
  }
  ```
  Register conditionally in `Banafsheh.Identity/Startup.cs`:
  `ISmsSender` → `KavenegarSmsSender` when `Banafsheh__Sms__ApiKey` is set,
  otherwise keep `LoggingSmsSender` (fail-safe for staging).
- **No credentials have been invented or committed.** Until the user provides
  the API key, production OTP delivery does not work end-to-end (BLOCKED).

### Login flows (verified on a fresh local stack)

- Admin: `POST /api/auth/login` with **email** + password → role
  `Administrator`. (Username is NOT accepted — identifiers are email/mobile.)
- Doctor: email + password (seeded via `Banafsheh__Seeding__DoctorUserPassword`).
- Patient: mobile + OTP (passwordless) → role `Patient`.
- Orchard Admin UI: `/orchard/Admin` (Orchard's own cookie login — separate
  from the JWT API).

### Known gaps (documented, not blocking)

- Staff endpoints answer 302 (redirect to Orchard login page) for
  authenticated-but-unauthorized users instead of 403 — no data is leaked;
  cosmetic API semantics. LOW.
- `dr.negar` / `dr.amir` receive NO role at seeding (`roles: []`); staff
  listing requires the staff permission — assign a Doctor/Staff role via
  Orchard Admin before relying on staff panel features. MEDIUM (operational).
- CORS on the Orchard host is `AllowAnyOrigin` — harmless today because auth
  is JWT-header based and cookies are not sent cross-origin, but tighten to
  the site origin(s) via configuration before public launch. MEDIUM.

---

## 4. Credential rotation runbook (NO operation executed — ready to run)

Applies to: (a) Orchard admin user, (b) Next.js service account
(`ORCHARD_ADMIN_*`), (c) seeded doctor accounts, (d) JWT signing key.

Preconditions: shell access on the deploy host; a maintenance window (JWT key
rotation signs out every active patient session); a fresh backup (§2).

1. **Backup first:** `pnpm run db:backup` + Orchard `App_Data` backup.
2. **JWT signing key:**
   - generate: `openssl rand -hex 64`
   - set platform env `Banafsheh__Jwt__SigningKey=<value>` (never in repo)
   - restart the backend container/process → all access+refresh tokens
     previously issued become invalid (signing secret changed) → patients
     simply log in again. Verify: `/orchard/api/auth/me` with an old token → 401.
3. **Orchard admin (AutoSetup-created admin):**
   - Option A (preferred): Orchard Admin → Settings → Users → admin → set new
     password in the UI.
   - Option B: platform env
     `OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword` only
     affects FRESH setups — it does NOT rotate an existing admin. Do not rely
     on it for rotation.
4. **Next.js service account:** must be the SAME user as (3) or a dedicated
   admin user. Update `ORCHARD_ADMIN_IDENTIFIER`/`ORCHARD_ADMIN_PASSWORD` in
   the platform env → restart Next. Verify: admin content edits still save.
5. **Doctor accounts:** Orchard Admin → Users → dr.negar / dr.amir → set new
   passwords; keep `Banafsheh__Seeding__DoctorUserPassword` unset in
   production so it never re-seeds a known value.
6. **Demo patient:** should not exist in production (Phase 16 guard). If an
   older deployment created it: Orchard Admin → Users → delete `patient.demo`,
   then delete its appointments (staff panel).
7. **Post-rotation verification:** OTP login as a real patient; admin login;
   one booking round-trip; check logs for auth failures.
8. **Never** print, commit, or mail credentials. Store them in the platform's
   secret manager.

---

## 5. Doctors, services & booking — data sources

- **Public pages** (doctors/services lists on the site) read **Prisma**
  (`contentDoctor`, `contentService`) — currently fictional DEMO content
  (doctors Rezaei/Mohammadi/…, prices in Rial) seeded by
  `scripts/seed-content.ts` (idempotent, `DEMO_SEED=true` gated,
  never touches `contactMessage`).
- **Booking** reads **Orchard** (`/orchard/api/clinic/doctors|services`) —
  names/prices there are Orchard content (seeded demo doctors: نگار موسوی,
  امیر کریمی + 2 unlinked).
- **Consequences documented for the user (no data invented):**
  1. The public site can show doctors that are NOT bookable (Prisma-only
     entries), and bookable Orchard doctors may differ from the public list —
     the booking form already filters `doctorUserId != null` client-side AND
     server-side (`DoctorExistsAsync` + `doctor_not_found` verified).
  2. Prices/durations shown on public pages (Prisma) are NOT the authoritative
     booking prices (Orchard). They must be reconciled before launch.
- **Unification recommendation (minimal, no big migration):** keep Orchard as
  the single source of truth for bookable doctors/services and have the
  public pages read the same Orchard API server-side (Next already has
  `getOrchardDoctors/getOrchardServices` helpers with status variants).
  Prisma content tables remain for blog/gallery only. Alternatively, a small
  sync job (Orchard → Prisma) could keep public pages fast/SEO-friendly while
  Orchard stays authoritative — decide with the clinic before launch.
- **DoctorPart → user linkage:** admin sets LinkedUser per doctor in Orchard
  Admin (Content → Doctor → LinkedUser field). A doctor without LinkedUser is
  not bookable (verified: forged content-item ID of an unlinked doctor →
  `400 doctor_not_found`).

---

## 6. Go-live checklist

- [ ] All env vars from §1 (M rows) set on the platform; `C` rows confirmed with the clinic.
- [ ] `Banafsheh__Jwt__SigningKey` set (backend boots — else it refuses).
- [ ] Orchard admin password rotated post-setup (§4).
- [ ] `ORCHARD_ADMIN_*` service account verified working (admin content edit round-trip).
- [ ] Doctors: LinkedUser set for every bookable doctor; working hours seeded.
- [ ] Content reconciliation: public pages (Prisma) vs booking (Orchard) show the SAME doctors/services/prices (§5) — clinic-approved real data, no demo entries.
- [ ] Prisma `contactMessage` inbox intact after any seeding (`seed-content.ts` never deletes it — verified).
- [ ] SMS provider API key configured + one real OTP round-trip tested with the clinic's phone.
- [ ] `pnpm run db:backup` + Orchard App_Data backup taken; restore rehearsal done once.
- [ ] Migrations understood: `db:migrate` = backup + apply pending only; migrations must stay additive (see MIGRATION.md).
- [ ] CORS tightened (MEDIUM, §3) — optional pre-launch hardening.
- [ ] Payments: `PAYMENTS_SANDBOX` unset/`false` in production until a real gateway is integrated.
- [ ] TLS: gateway listens plain HTTP :81 — confirm the platform terminates TLS in front of Caddy (HSTS not set inside the app).
- [ ] Logs: verify OTP codes never appear in logs (LoggingSmsSender redacts; smoke-tested).
- [ ] Demo data absent: no `patient.demo`, no fictional bookings in the staff panel.
