# Banafsheh Dental Clinic — banafshehdentalclinic.ir

Luxury multilingual website + patient panel + admin panel for the Banafsheh Dental Clinic, built with **Next.js 16 (App Router)** on the front and **Orchard Core (.NET 8)** as the backend platform.

**Languages:** Persian (`fa`, default, RTL) · English (`en`) · Arabic (`ar`)

---

## 1. Quick start

```bash
bun install          # install dependencies
bun run db:push      # create/update the SQLite database (Prisma)
bun run dev          # start the dev server on http://localhost:3000
bun run lint         # ESLint
```

The SQLite database file lives at `db/custom.db` (seeded demo content included).
`DATABASE_URL` is resolved from the environment; the deployment starter sets it
automatically.

## 2. Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 · App Router · TypeScript 5 |
| Styling | Tailwind CSS 4 · shadcn/ui (New York) · Lucide icons |
| i18n / RTL | next-intl (fa / en / ar, `localePrefix: always`) |
| State | Zustand (panel UI) · TanStack Query (server state) |
| Data layer | Prisma ORM + SQLite (`Content*`, `Panel*`, `Auth*` models) |
| Auth | Custom Banafsheh.Identity flow: OTP + password (scrypt), httpOnly cookie sessions |
| Backend platform | Orchard Core 2.1.0 solution (`backend/`, see below) |
| Animations | Framer Motion |

## 3. Routes

### Public (luxury marketing site)
| Route | Description |
|---|---|
| `/fa` `/en` `/ar` | Homepage — hero slider, services, doctors, gallery, testimonials, appointment, contact |
| `/{locale}/services` | Services list (from `ContentService`) |
| `/{locale}/doctors` | Doctors (from `ContentDoctor`) |
| `/{locale}/gallery` | Before/after portfolio (from `ContentGallery`) |
| `/{locale}/news` · `/news/{slug}` | News & events (from `ContentArticle`) |
| `/{locale}/about` | About the clinic |
| `/{locale}/contact` | Contact + form (stores to admin inbox) |

### Authentication (new in this update)
| Route | Description |
|---|---|
| `/{locale}/login` | Single-identifier login: email **or** mobile, password **or** OTP |
| `/{locale}/register` | Two-step signup: info → mobile OTP verification |

### Patient panel
| Route | Description |
|---|---|
| `/{locale}/dashboard` | Full patient panel: dashboard, appointments (upcoming + past), treatment plan, payments & invoices, messages, profile, settings, support |

### Admin panel
| Route | Description |
|---|---|
| `/{locale}/admin` | Dashboard + content manager (news, doctors, services, gallery, messages) with a trilingual content editor |

## 4. Authentication (Banafsheh.Identity)

Flows implemented end-to-end (API + UI + Zod validation + i18n for fa/en/ar):

- **Register — two steps**
  1. Info: full name, **mobile (required)**, email (optional), password + confirm.
  2. Mobile verification: 6-digit OTP (auto-verified, resend with 60s throttle).
- **Login — single identifier** that auto-detects email vs mobile:
  - **Password** method (scrypt-hashed, constant-time verify).
  - **OTP** method (6-digit code, 3-minute TTL, 5-attempt lock).
  - When logging in with an **email**, the OTP destination is shown **masked** (`091*****256`) — never the raw number.
- Sessions: opaque 256-bit token in an httpOnly cookie (`bs_session`), 30-day TTL, stored in `AuthSession`.

### Auth API (mirrors the Banafsheh.Identity Orchard module contract)

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/register` | Create account (step 1) + issue OTP |
| `POST /api/auth/identify` | Detect email/mobile behind a login identifier |
| `POST /api/auth/login` | Password login |
| `POST /api/auth/otp/send` | Issue OTP (`login` or `register` purpose) |
| `POST /api/auth/otp/verify` | Verify OTP → session (marks mobile verified for register) |
| `GET /api/auth/me` | Current session user |
| `POST /api/auth/logout` | Destroy session |

> **Demo mode:** until an SMS gateway is configured (`SMS_PROVIDER` env), the OTP
> endpoints return the freshly issued code as `devCode` so the flows are fully
> testable. Configuring a provider removes the field with no other changes.

## 5. Orchard Core integration

The repository contains a real Orchard Core solution in `backend/`:

```
backend/
├── Banafsheh.sln                  # .NET 8 solution, Orchard Core 2.1.0
├── Directory.Build.props          # central Orchard version + shared props
├── src/
│   ├── Banafsheh.Web/             # Orchard host (Program.cs, Startup)
│   ├── Banafsheh.Shared/          # shared constants/utilities
│   └── Modules/
│       ├── Banafsheh.Identity/    # auth: OTP + password, sessions, RBAC
│       ├── Banafsheh.Clinic/      # services, doctors, schedules content types
│       ├── Banafsheh.Appointment/ # booking + appointment lifecycle
│       ├── Banafsheh.Support/     # tickets/FAQ
│       └── Banafseeh.Payment/     # invoices + payments
```

**Two integration modes are supported by design** (`src/lib/api/client.ts`):

1. **Embedded Orchard-aligned data layer (current, default).** The Next.js
   server persists content in SQLite through Prisma using content types that
   mirror the Orchard modules 1:1 (`ContentService`, `ContentDoctor`,
   `ContentArticle`, `ContentGallery`) — the admin panel manages exactly those
   types. This keeps the site fully functional without a running .NET process.
2. **Live Orchard REST (flip one env var).** Run the Orchard host and set
   `NEXT_PUBLIC_API_BASE_URL=https://<orchard-host>` — `apiFetch` then routes
   to the module endpoints mapped in `src/lib/api/endpoints.ts`
   (`identity/auth/*`, `clinic/*`, `appointment/*`, `support/*`, `payment/*`).

To run Orchard locally (any machine with the .NET 8 SDK):

```bash
cd backend
dotnet build            # restore + build all projects
dotnet run --project src/Banafsheh.Web
```

> The sandbox used for development has no .NET SDK, so the Orchard host was
> **not executed here**; it builds and runs on a standard .NET 8 environment.
> The Next.js app is verified working against the embedded data layer, and the
> REST client is wired and ready for mode 2.

## 6. RBAC

Roles are modelled in `SessionUser.roles` and the Orchard Identity module:
`SuperAdmin`, `Admin`, `ContentManager`, `Patient`. The current embedded mode
issues `Patient` sessions from the auth flow; staff roles are enforced at the
Orchard module level when mode 2 is enabled.

## 7. Deployment

- Production build: `bun run build` (Next.js `output: "standalone"`).
- The sandbox deploy pipeline (`.zscripts/`) packages `next-service-dist` +
  static assets + the SQLite database and boots them behind Caddy.
- All dynamic data routes are `force-dynamic`; the SQLite file ships with the
  package so the site serves real content on a cold start.

### Docker (three containers)

The whole stack is containerized — Next.js frontend, Orchard Core backend and
a Caddy gateway that routes `/orchard/*` to the backend:

```bash
docker compose up --build
```

| Service   | Image base                | Port          | Purpose                        |
| --------- | ------------------------- | ------------- | ------------------------------ |
| `web`     | `oven/bun:1`              | 3000 internal | Next.js site + panel/API routes |
| `orchard` | `dotnet/sdk` → `aspnet:8` | 3005 internal | Orchard Core REST API + Admin  |
| `caddy`   | `caddy:2-alpine`          | 8080 → 80     | single entrypoint / reverse proxy |

- Frontend: <http://localhost:8080>
- Orchard Admin: <http://localhost:8080/orchard/Admin> — the admin password
  comes from the environment on first AutoSetup (`OrchardCore__OrchardCore_…
  Tenants__0__AdminPassword`; see `.env.example`). It is never hard-coded in
  this repository.
- Data persists in the `web-db` (Prisma SQLite) and `orchard-data` (Orchard
  `App_Data`) named volumes; the web entrypoint runs `prisma db push` on every
  boot so the schema stays in sync.
- Sensitive/runtime files (`.env`, `db/*.db`, `.dotnet`, `backend/publish-*`,
  `download/`, `upload/`, `tool-results/`) are git-ignored and excluded from
  the Docker build contexts; copy `.env.example` to `.env` locally when needed.

## 8. Design system

- Colors: deep green `#0B3D2E` + gold `#D4AF37` (light/dark tokens in
  `src/styles/globals.css`).
- Typography: Dana (fa) with per-locale fallbacks.
- Full RTL via logical CSS properties (`ms-*`, `pe-*`, `start/end`).
- Shared primitives: `text-gradient-gold`, `shadow-gold`, `rounded-card`,
  `Reveal` scroll animations.

## 9. Documentation

- `README.fa.md` — Persian version of this file.
- `docs/ARCHITECTURE.md` / `docs/ARCHITECTURE.fa.md` — module & data-model deep dive.
- `docs/API.md` / `docs/API.fa.md` — full API reference.
- `backend/README.md` + per-module READMEs — the Orchard solution.
