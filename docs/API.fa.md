# مرجع API — کلینیک دندان‌پزشکی بنفشه

> نسخه انگلیسی: `docs/API.md`
> Base URL: همان دامنه (`/api/*`). همه بدنه‌ها JSON هستند. همه پاسخ‌ها با پاکت
> `{ ok: boolean, data?: T, error?: "ERROR_CODE" }` ارسال می‌شوند.

## احراز هویت — Banafsheh.Identity

### `POST /api/auth/register`
ساخت حساب بیمار (مرحله ۱ ثبت‌نام) و صدور OTP موبایل.

درخواست:
```json
{
  "fullName": "سارا محمدی",
  "phone": "09121234567",
  "email": "sara@example.com",
  "password": "AtLeast8Chars",
  "locale": "fa"
}
```

پاسخ `201`:
```json
{
  "ok": true,
  "data": {
    "phone": "09121234567",
    "expiresInSec": 180,
    "devCode": "464226"
  }
}
```

خطاها: `AUTH_VALIDATION_FAILED` (400)، `AUTH_PHONE_TAKEN` / `AUTH_EMAIL_TAKEN`
(409)، `AUTH_SERVER_ERROR` (500).

### `POST /api/auth/identify`
تشخیص هویت پشت شناسه ورود (ایمیل یا موبایل).

درخواست: `{ "identifier": "sara@example.com" | "09121234567" }`

پاسخ `200`:
```json
{ "ok": true, "data": {
  "kind": "email",
  "maskedPhone": "091*****567",
  "hasPassword": true
}}
```

خطاها: `AUTH_ACCOUNT_NOT_FOUND` (404)، `AUTH_INVALID_IDENTIFIER` (400).

### `POST /api/auth/login`
ورود با رمز عبور. در موفقیت کوکی httpOnly با نام `bs_session` تنظیم می‌شود.

درخواست: `{ "identifier": "...", "password": "..." }`

پاسخ `200`: `{ "ok": true, "data": { "user": { id, fullName, phone, email, roles: ["Patient"] } } }`

خطاها: `AUTH_INVALID_CREDENTIALS` (401)، `AUTH_VALIDATION_FAILED` (400).

### `POST /api/auth/otp/send`
صدور کد ۶ رقمی. `purpose` برابر `login` یا `register` است. شناسه می‌تواند ایمیل
باشد (حساب را پیدا و به موبایل همان حساب ارسال می‌کند) یا شماره موبایل.

پاسخ `200`: `{ "ok": true, "data": { "expiresInSec": 180, "devCode": "..." } }`

خطاها: `AUTH_ACCOUNT_NOT_FOUND` (404).

### `POST /api/auth/otp/verify`
تأیید OTP و ساخت کوکی نشست. برای `register` وضعیت موبایل به «تأییدشده» تغییر
می‌کند.

درخواست: `{ "identifier": "...", "code": "123456", "purpose": "login" | "register" }`

پاسخ `200`: همان ساختار `user` در ورود.

خطاها: `AUTH_CODE_EXPIRED`، `AUTH_CODE_LOCKED`، `AUTH_CODE_MISMATCH`،
`AUTH_NO_CODE`، `AUTH_ACCOUNT_NOT_FOUND` (400/404).

### `GET /api/auth/me`
`{ "ok": true, "data": { "user": null | { id, fullName, phone, email, roles } } }`

### `POST /api/auth/logout`
نابودی نشست و پاک کردن کوکی. `{ "ok": true }`

## محتوای عمومی

| اندپوینت | عملکرد |
|---|---|
| `POST /api/contact` | ذخیره پیام فرم تماس (با اعتبارسنجی) |
| `GET/POST /api/appointments` | نوبت‌دهی عمومی |

## مدیر محتوای ادمین

| اندپوینت | عملکرد |
|---|---|
| `GET /api/admin/{entity}` | فهرست (`news`، `doctors`، `services`، `gallery`) |
| `POST /api/admin/{entity}` | ساخت |
| `GET /api/admin/{entity}/{id}` | خواندن یکی |
| `PATCH /api/admin/{entity}/{id}` | به‌روزرسانی |
| `DELETE /api/admin/{entity}/{id}` | حذف |

## پنل بیمار

| اندپوینت | عملکرد |
|---|---|
| `GET /api/panel` | خلاصه کامل: پروفایل، نوبت‌ها، فاکتورها، پیام‌ها، جلسات درمان، تنظیمات |
| `POST /api/panel` | اکشن‌ها: `message.read`، `invoice.pay`، `settings.update` |

## قرارداد REST Orchard (حالت ب)

وقتی `NEXT_PUBLIC_API_BASE_URL` به هاست در حال اجرای Banafsheh.Web اشاره کند،
همان عملیات منطقی توسط ماژول‌های Orchard سرو می‌شوند:

| ماژول | اندپوینت‌ها |
|---|---|
| Banafsheh.Identity | `identity/auth/login`، `identity/auth/register`، `identity/auth/me` |
| Banafsheh.Clinic | `clinic/services`، `clinic/doctors`، `clinic/schedules` |
| Banafsheh.Appointment | `appointment/appointments` (+ `/{id}`، `/{id}/cancel`) |
| Banafsheh.Support | `support/tickets` (+ `/{id}`)، `support/faq` |
| Banafsheh.Payment | `payment/invoices`، `payment/invoices/{id}/pay` |

نقشه مرجع در `src/lib/api/endpoints.ts` قرار دارد.
