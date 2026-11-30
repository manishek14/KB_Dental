# API Reference — Banafsheh Dental Clinic

> Persian version: `docs/API.fa.md`
> Base URL: same origin (`/api/*`). All bodies are JSON. All responses use the
> envelope `{ ok: boolean, data?: T, error?: "ERROR_CODE" }`.

## Authentication — Banafsheh.Identity

### `POST /api/auth/register`
Create the patient account (register step 1) and issue a mobile OTP.

Request:
```json
{
  "fullName": "Sara Mohammadi",
  "phone": "09121234567",
  "email": "sara@example.com",   // optional
  "password": "AtLeast8Chars",
  "locale": "fa"                  // fa | en | ar
}
```

Response `201`:
```json
{
  "ok": true,
  "data": {
    "phone": "09121234567",
    "expiresInSec": 180,
    "devCode": "464226"           // demo mode only (no SMS_PROVIDER)
  }
}
```

Errors: `AUTH_VALIDATION_FAILED` (400), `AUTH_PHONE_TAKEN` / `AUTH_EMAIL_TAKEN`
(409), `AUTH_SERVER_ERROR` (500).

### `POST /api/auth/identify`
Detect what lives behind a login identifier.

Request: `{ "identifier": "sara@example.com" | "09121234567" }`

Response `200`:
```json
{ "ok": true, "data": {
  "kind": "email",                // "email" | "phone"
  "maskedPhone": "091*****567",   // present for kind=email
  "hasPassword": true
}}
```

Errors: `AUTH_ACCOUNT_NOT_FOUND` (404), `AUTH_INVALID_IDENTIFIER` (400).

### `POST /api/auth/login`
Password login. Sets the `bs_session` httpOnly cookie on success.

Request: `{ "identifier": "...", "password": "..." }`

Response `200`: `{ "ok": true, "data": { "user": { id, fullName, phone, email, roles: ["Patient"] } } }`

Errors: `AUTH_INVALID_CREDENTIALS` (401), `AUTH_VALIDATION_FAILED` (400).

### `POST /api/auth/otp/send`
Issue a 6-digit OTP. `purpose` is `login` or `register`. The identifier may be
an email (resolves the account, sends to its mobile) or a mobile number.

Response `200`: `{ "ok": true, "data": { "expiresInSec": 180, "devCode": "..." } }`

Errors: `AUTH_ACCOUNT_NOT_FOUND` (404).

### `POST /api/auth/otp/verify`
Verify the OTP. Creates the session cookie. For `register` purpose it also
marks the mobile as verified.

Request: `{ "identifier": "...", "code": "123456", "purpose": "login" | "register" }`

Response `200`: same `user` shape as login.

Errors: `AUTH_CODE_EXPIRED`, `AUTH_CODE_LOCKED`, `AUTH_CODE_MISMATCH`,
`AUTH_NO_CODE`, `AUTH_ACCOUNT_NOT_FOUND` (all 400/404).

### `GET /api/auth/me`
`{ "ok": true, "data": { "user": null | { id, fullName, phone, email, roles } } }`

### `POST /api/auth/logout`
Destroys the session and clears the cookie. `{ "ok": true }`

## Public content

| Endpoint | Purpose |
|---|---|
| `POST /api/contact` | Store a contact-form submission (validated) |
| `GET/POST /api/appointments` | Public appointment booking |

## Admin content manager

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/{entity}` | List entities (`news`, `doctors`, `services`, `gallery`) |
| `POST /api/admin/{entity}` | Create |
| `GET /api/admin/{entity}/{id}` | Read one |
| `PATCH /api/admin/{entity}/{id}` | Update |
| `DELETE /api/admin/{entity}/{id}` | Delete |

## Patient panel

| Endpoint | Purpose |
|---|---|
| `GET /api/panel` | Full overview: profile, appointments, invoices, messages, treatment sessions, settings |
| `POST /api/panel` | Actions: `message.read`, `invoice.pay`, `settings.update` |

## Orchard REST contract (mode B)

When `NEXT_PUBLIC_API_BASE_URL` points at the running Banafsheh.Web host, the
same logical operations are served by the Orchard modules:

| Module | Endpoints |
|---|---|
| Banafsheh.Identity | `identity/auth/login`, `identity/auth/register`, `identity/auth/me` |
| Banafsheh.Clinic | `clinic/services`, `clinic/doctors`, `clinic/schedules` |
| Banafsheh.Appointment | `appointment/appointments` (+ `/{id}`, `/{id}/cancel`) |
| Banafsheh.Support | `support/tickets` (+ `/{id}`), `support/faq` |
| Banafsheh.Payment | `payment/invoices`, `payment/invoices/{id}/pay` |

See `src/lib/api/endpoints.ts` for the canonical map.
