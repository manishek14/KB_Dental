# Architecture — Banafsheh Dental Clinic

> Persian version: `docs/ARCHITECTURE.fa.md`

## 1. High-level topology

```
┌──────────────────────────────────────────────────────────────────┐
│                        Visitors (fa / en / ar)                   │
└───────────────▲──────────────────────────────▲───────────────────┘
                │                              │
     Marketing site + auth pages        Patient panel (/dashboard)
                │                              │
┌───────────────┴──────────────────────────────┴───────────────────┐
│                Next.js 16 App Router (server components)         │
│   src/app/[locale]/(public) (auth) (patient) (admin) + /api/*    │
└───────────────┬──────────────────────────────────────────────────┘
                │  src/lib/api/client.ts  (apiFetch + endpoints map)
                ▼
┌──────────────────────────────────────────────────────────────────┐
│  Data layer — two interchangeable modes                          │
│  A) Embedded: Prisma + SQLite  (default, always available)       │
│  B) Orchard REST: Banafsheh.Web host via NEXT_PUBLIC_API_BASE_URL│
└──────────────────────────────────────────────────────────────────┘
```

## 2. Route groups

| Group | Segment | Contents |
|---|---|---|
| `(public)` | marketing pages | homepage, services, doctors, gallery, news, about, contact |
| `(auth)` | authentication | `login`, `register` (luxury split layout) |
| `(patient)` | patient area | `dashboard` (full SPA-style panel) |
| `(admin)` | staff area | `admin` content manager |
| `[...rest]` | catch-all | localized 404 |

Every route is served under `[locale]` (fa/en/ar) with RTL for fa/ar.
`setRequestLocale` is called in every server page for static-render support.

## 3. Modules → data models

The five Orchard modules planned for the clinic map to models as follows:

### Banafsheh.Identity
- Embedded models: `PatientAccount`, `AuthOtpCode`, `AuthSession`
- Passwords: scrypt (`salt:hash`, node:crypto), constant-time verification
- OTP: 6 digits, 3-minute TTL, consumed on success, 5-attempt lock, previous
  codes invalidated on re-issue
- Sessions: opaque 256-bit token, httpOnly cookie `bs_session`, 30-day TTL
- Orchard counterpart: `backend/src/Modules/Banafsheh.Identity` exposes
  `identity/auth/*` REST endpoints with the same contract

### Banafsheh.Clinic
- Embedded models: `ContentService`, `ContentDoctor` (trilingual fields:
  `*Fa/*En/*Ar`, `published`, `order`, `image`, `icon`)
- Public pages and the admin editor both target exactly these types
- Orchard counterpart: clinic content types + `clinic/*` endpoints

### Banafsheh.Appointment
- Embedded model: `PanelAppointment` (code, service, doctor, startAt,
  durationMin, price, status) + public booking endpoint `/api/appointments`
- Orchard counterpart: appointment content items + lifecycle endpoints
  (`appointment/appointments`, `/cancel`)

### Banafsheh.Support
- Embedded models: `PanelMessage` (patient inbox), `ContactMessage` (admin
  inbox from the public contact form)
- Orchard counterpart: tickets + FAQ (`support/tickets`, `support/faq`)

### Banafsheh.Payment
- Embedded model: `PanelInvoice` (code, title, amount, dueAt, paidAt, status)
  with a "pay" panel action that mutates status
- Orchard counterpart: invoices (`payment/invoices`, `payment/invoices/{id}/pay`)

## 4. Patient panel

`/{locale}/dashboard` renders `PatientPanelApp` — a client SPA with:

- Sidebar + topbar (desktop) and Sheet drawer (mobile), fully RTL-aware
- Views: `dashboard`, `appointments` (upcoming/past), `treatment`, `invoices`,
  `messages`, `profile`, `settings`, `support`
- Data via TanStack Query from `/api/panel` (GET overview, POST actions:
  `message.read`, `invoice.pay`, `settings.update`) — backed by the seeded
  `PanelPatient` demo record in embedded mode; wired for account-scoped data
  when Orchard Identity provides the session context

## 5. Admin panel

- `AdminShell` layout + entity pages generated from the registry in
  `src/lib/admin/entities.ts` (news, doctors, services, gallery, messages)
- Generic REST: `GET/POST /api/admin/{entity}`, `GET/PATCH/DELETE
  /api/admin/{entity}/{id}` with whitelisted fields per entity
- Trilingual `content-editor.tsx` used by all content types
- System status card reflects the CMS layer (Orchard Core contract,
  module version 1.0.0, content counts, unread messages)

## 6. Internationalization

- `next-intl` with `localePrefix: always`; fa is the default locale
- Messages per locale in `src/messages/{locale}.json`; namespaces:
  `meta, common, nav, theme, localeSwitcher, home, services, why, appointment,
  contact, pages, patient, admin, footer, errors, panel, auth`
- Direction via `getDirection(locale)`; components use logical utilities
  (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`) so a single markup serves
  LTR and RTL
- Validation error codes (`AUTH_*`) are translated by the `auth.errors`
  namespace, keeping schemas framework/locale agnostic

## 7. Rendering strategy

- Static (SSG): home, about, contact and other content pages per locale
- Dynamic (`force-dynamic`): all DB-backed pages (services, doctors, gallery,
  news, dashboard, admin) and every `/api/*` route
- `output: "standalone"` for the production deploy pipeline

## 8. Security notes

- OTP/identifier endpoints never reveal whether a phone or email exists
  beyond what the flow requires (register: phone-taken is explicit to avoid
  duplicate accounts; identify: 404 without enumeration hints beyond the
  product decision)
- Masked mobile (`091*****256`) is the only phone form shown during email login
- Session cookies: `httpOnly`, `sameSite=lax`, `secure` in production
- Password hashing: scrypt with per-password salt; verification constant-time
