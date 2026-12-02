# Banafsheh Dental Clinic — Orchard Core Backend
# کلینیک دندانپزشکی بنفشه — بک‌اند Orchard Core

<p align="center"><b>English</b> | <a href="#فارسی">فارسی</a></p>

---

## English

The modular backend of the Banafsheh Dental Clinic website, built on **Orchard Core 2.1.0 (ASP.NET Core, .NET 8)** with a custom module suite. This is the **real backend** of the project: the Next.js frontend talks to its REST APIs and the clinic team manages content, appointments, tickets and payments through the real Orchard Admin UI.

### Project layout

```
backend/
├── Banafsheh.sln
├── run-dev.sh                     # starts the backend on http://127.0.0.1:3005
└── src/
    ├── Banafsheh.Web              # Orchard Core host (SQLite, AutoSetup, /orchard path base)
    ├── Banafsheh.Shared           # constants, enums, abstractions, DTOs
    └── Modules/
        ├── Banafsheh.Identity     # registration + mobile OTP + JWT auth + roles
        ├── Banafsheh.Clinic       # services, doctors, working hours, time slots
        ├── Banafsheh.Appointment  # requests, bookings, cancellation policy
        ├── Banafsheh.Support      # tickets, attachments (≤10MB), notifications
        └── Banafsheh.Payment      # invoices, payments, penalty/refunds
```

### How to run

Requirements: [.NET SDK 8](https://dotnet.microsoft.com/download/dotnet/8.0)

```bash
cd backend
bash run-dev.sh            # OR: dotnet run --project src/Banafsheh.Web
```

On the **first request** the site is provisioned automatically (unattended AutoSetup):
SQLite database at `src/Banafsheh.Web/App_Data/Sites/Default/OrchardCore.db`,
all Banafsheh features enabled, roles created, sample content seedable via the REST API.

| What | URL |
| --- | --- |
| Orchard REST API base | `http://127.0.0.1:3005/orchard/api` |
| **Real Orchard Admin UI** | `http://127.0.0.1:3005/orchard/Admin` (also proxied at `/orchard/Admin` through the Next.js origin / gateway) |
| Admin account | `admin` — password comes from the environment (`OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword` on fresh setups); it is never stored in the repository. Rotate any credential that was ever committed.

### RBAC roles

| Role | Capabilities |
| --- | --- |
| `SuperAdmin` | everything incl. users & roles management |
| `Admin` | clinic content, appointments, tickets, payments |
| `ContentManager` | content authoring (services, doctors, news) |
| `Patient` | patient panel: own appointments, tickets, invoices, profile |

JWT bearer tokens (HS256) are issued by `Banafsheh.Identity`; the signing key is read
from configuration `Banafsheh:Jwt:SigningKey` — **a dev default is used when unset,
production must override it** (e.g. env var `Banafsheh__Jwt__SigningKey`).

### REST API endpoints

**Auth** (`/api/auth`)
- `POST /api/auth/register` — create account (mobile required, email optional) + send OTP
- `POST /api/auth/verify-otp` — verify OTP → JWT pair
- `POST /api/auth/login` — single identifier (email **or** mobile) with password or OTP
- `POST /api/auth/otp` — request a login OTP
- `POST /api/auth/refresh` — refresh-token rotation
- `POST /api/auth/logout` — revoke refresh token
- `GET/PUT /api/auth/me` — profile (JWT)

**Appointments** (`/api/appointments`)
- `POST /api/appointments/request` — book (guest + logged-in)
- `GET /api/appointments/slots?doctorUserId=&date=&durationMinutes=` — availability
- `GET /api/appointments/mine`, `GET /api/appointments/{id}`
- `POST /api/appointments/{id}/cancel` — 1-hour rule + 15% penalty window (≤24h)
- `GET /api/appointments/all` (staff), `POST /api/appointments/{id}/status` (staff)

**Clinic** (`/api/clinic`)
- `GET|POST|PUT|DELETE /api/clinic/services[/{id}]`
- `GET|POST|PUT|DELETE /api/clinic/doctors[/{id}]`
- `GET|PUT /api/clinic/doctors/{doctorUserId}/working-hours`
- `GET /api/clinic/doctors/{doctorUserId}/slots`

**Patient panel** (`/api/patient`)
- `GET /api/patient/dashboard` — appointments + invoices + tickets + notifications

**Support** (`/api/support`, `/api/notifications`)
- `POST /api/support/tickets`, `GET /api/support/tickets/mine`
- `GET/POST /api/support/tickets/{id}/messages` — multipart with ≤5 files, ≤10MB each (stored in DB)
- `GET /api/support/admin/tickets` (staff), `POST /api/support/tickets/{id}/status` (staff)
- `GET /api/notifications`, `GET /api/notifications/unread-count`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`

**Payments** (`/api/payments`)
- `GET /api/payments/invoices`, `GET /api/payments/invoices/{id}`
- `POST /api/payments/invoices/{id}/pay` — mock gateway (replace with a real PSP)
- `GET|POST /api/payments/admin/invoices` (staff)

### Frontend integration

- The Next.js admin dashboard consumes these APIs server-side (`src/lib/orchard.ts`)
  and links to the real Orchard Admin at `/orchard/Admin` — the fake admin label is gone.
- All frontend traffic targets the same origin: `/orchard/...` is proxied by
  Caddy (`Caddyfile`) and Next.js rewrites to port `3005`.

---

## فارسی

بک‌اند ماژولار وب‌سایت کلینیک دندانپزشکی بنفشه بر پایه **Orchard Core 2.1.0 (ASP.NET Core، .NET 8)** با مجموعه ماژول‌های اختصاصی. این همان **بک‌اند واقعی** پروژه است: فرانت‌اند Next.js با REST APIهای همین بک‌اند کار می‌کند و تیم کلینیک از طریق پنل مدیریت واقعی Orchard محتوا، نوبت‌ها، تیکت‌ها و پرداخت‌ها را مدیریت می‌کند.

### ساختار پروژه

```
backend/
├── Banafsheh.sln
├── run-dev.sh                     # اجرای بک‌اند روی http://127.0.0.1:3005
└── src/
    ├── Banafsheh.Web              # میزبان Orchard Core (SQLite، AutoSetup، پیشوند /orchard)
    ├── Banafsheh.Shared           # ثابت‌ها، Enumها، انتزاع‌ها و DTOهای مشترک
    └── Modules/
        ├── Banafsheh.Identity     # ثبت‌نام + OTP موبایل + JWT + نقش‌ها
        ├── Banafsheh.Clinic       # خدمات، پزشکان، شیفت‌ها و اسلات‌های زمانی
        ├── Banafsheh.Appointment  # درخواست‌ها، رزرو و سیاست لغو نوبت
        ├── Banafsheh.Support      # تیکت، پیوست‌ها (حداکثر ۱۰ مگابایت)، نوتیفیکیشن‌ها
        └── Banafsheh.Payment      # فاکتور، پرداخت و جریمه/بازگشت وجه
```

### نحوه اجرا

پیش‌نیاز: [.NET SDK 8](https://dotnet.microsoft.com/download/dotnet/8.0)

```bash
cd backend
bash run-dev.sh            # یا: dotnet run --project src/Banafsheh.Web
```

در **اولین درخواست** سایت به‌صورت خودکار نصب می‌شود (AutoSetup بدون ویزارد):
دیتابیس SQLite در `src/Banafsheh.Web/App_Data/Sites/Default/OrchardCore.db`،
همه ماژول‌های بنفشه فعال، نقش‌ها ساخته می‌شوند و داده نمونه از طریق REST API قابل ثبت است.

| مورد | آدرس |
| --- | --- |
| مبنای REST API | `http://127.0.0.1:3005/orchard/api` |
| **پنل مدیریت واقعی Orchard** | `http://127.0.0.1:3005/orchard/Admin` (از طریق دامنه Next.js هم روی `/orchard/Admin` در دسترس است) |
| حساب مدیر | `admin` — رمز عبور فقط از متغیر محیطی خوانده می‌شود (`OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword` برای راه‌اندازی اولیه)؛ هرگز در مخزن ذخیره نمی‌شود و اعتبارنامه افشاشده قبلی باید تعویض شده باشد. |

### نقش‌ها (RBAC)

| نقش | دسترسی‌ها |
| --- | --- |
| `SuperAdmin` | همه‌چیز شامل مدیریت کاربران و نقش‌ها |
| `Admin` | محتوای کلینیک، نوبت‌ها، تیکت‌ها و پرداخت‌ها |
| `ContentManager` | تولید محتوا (خدمات، پزشکان، اخبار) |
| `Patient` | پنل بیمار: نوبت‌ها، تیکت‌ها و فاکتورهای خودش |

توکن‌های JWT (HS256) توسط `Banafsheh.Identity` صادر می‌شوند؛ کلید امضا از تنظیمات
`Banafsheh:Jwt:SigningKey` خوانده می‌شود — **در حالت توسعه یک کلید پیش‌فرض استفاده
می‌شود و در محیط تولید الزاماً باید بازنویسی شود** (متغیر محیطی `Banafsheh__Jwt__SigningKey`).

### نقاط پایانی REST API

**احراز هویت** (`/api/auth`): ثبت‌نام دومرحله‌ای با OTP، ورود با یک فیلد (ایمیل یا موبایل) با رمز یا OTP، رفرش توکن، خروج و پروفایل — کامل در لیست انگلیسی بالا.

**نوبت‌ها** (`/api/appointments`): درخواست نوبت (مهمان + کاربر)، اسلات‌های آزاد، نوبت‌های من، لغو با قانون یک ساعت قبل و جریمه ۱۵٪ در بازه ۲۴ ساعت، مدیریت نوبت‌ها برای کارکنان.

**کلینیک** (`/api/clinic`): CRUD خدمات و پزشکان، شیفت‌های هفتگی و اسلات‌های قابل رزرو.

**پنل بیمار** (`/api/patient`): داشبورد تجمیعی (نوبت‌ها + فاکتورها + تیکت‌ها + اعلان‌ها).

**پشتیبانی** (`/api/support`، `/api/notifications`): تیکت با پیام و پیوست (حداکثر ۵ فایل ۱۰ مگابایتی، ذخیره در دیتابیس)، مدیریت تیکت برای کارکنان، اعلان‌های کاربر.

**پرداخت** (`/api/payments`): فاکتورها، درگاه آزمایشی (جایگزینی با درگاه واقعی) و مدیریت فاکتورها.

### اتصال به فرانت‌اند

- داشبورد مدیریت Next.js همین APIها را سمت سرور مصرف می‌کند (`src/lib/orchard.ts`)
  و دکمه ورود به پنل واقعی Orchard را در `/orchard/Admin` نشان می‌دهد — برچسب تقلبی «Orchard Core» حذف شده است.
- کل ترافیک فرانت‌اند به همان دامنه می‌رود: مسیر `/orchard/...` توسط Caddy
  (`Caddyfile`) و rewrite های Next.js به پورت `3005` منتقل می‌شود.
