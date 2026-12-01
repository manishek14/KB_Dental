# معماری — کلینیک دندان‌پزشکی بنفشه

> نسخه انگلیسی: `docs/ARCHITECTURE.md`

## ۱. نمای کلی توپولوژی

```
┌──────────────────────────────────────────────────────────────────┐
│                     بازدیدکنندگان (fa / en / ar)                 │
└───────────────▲──────────────────────────────▲───────────────────┘
                │                              │
      سایت معرفی + صفحات احراز هویت       پنل بیمار (/dashboard)
                │                              │
┌───────────────┴──────────────────────────────┴───────────────────┐
│            Next.js 16 App Router (کامپوننت‌های سرور)             │
│   src/app/[locale]/(public) (auth) (patient) (admin) + /api/*    │
└───────────────┬──────────────────────────────────────────────────┘
                │  src/lib/api/client.ts  (apiFetch + نقشه اندپوینت‌ها)
                ▼
┌──────────────────────────────────────────────────────────────────┐
│        لایه داده — دو حالت قابل تعویض                            │
│  الف) نهفته: Prisma + SQLite (پیش‌فرض، همیشه در دسترس)            │
│  ب) Orchard REST: هاست Banafsheh.Web با NEXT_PUBLIC_API_BASE_URL │
└──────────────────────────────────────────────────────────────────┘
```

## ۲. گروه‌های مسیر

| گروه | بخش | محتوا |
|---|---|---|
| `(public)` | صفحات معرفی | صفحه اصلی، خدمات، پزشکان، گالری، اخبار، درباره، تماس |
| `(auth)` | احراز هویت | `login`، `register` (لایوت دوستونه لوکس) |
| `(patient)` | ناحیه بیمار | `dashboard` (پنل کامل به سبک SPA) |
| `(admin)` | ناحیه کارکنان | مدیر محتوای `admin` |
| `[...rest]` | catch-all | صفحه ۴۰۴ بومی‌سازی‌شده |

همه مسیرها زیر `[locale]` (fa/en/ar) سرو می‌شوند و fa/ar راست‌به‌چپ هستند.
`setRequestLocale` در هر صفحه سرور برای پشتیبانی رندر استاتیک صدا زده می‌شود.

## ۳. ماژول‌ها ← مدل‌های داده

پنج ماژول Orchard برنامه‌ریزی‌شده برای کلینیک به این شکل نگاشت می‌شوند:

### Banafsheh.Identity
- مدل‌های نهفته: `PatientAccount`، `AuthOtpCode`، `AuthSession`
- رمز عبور: scrypt (قالب `salt:hash` با node:crypto)، مقایسه زمان-ثابت
- OTP: ۶ رقم، مهلت ۳ دقیقه، مصرف در موفقیت، قفل پس از ۵ تلاش، باطل‌سازی
  کدهای قبلی هنگام صدور مجدد
- نشست‌ها: توکن ۲۵۶ بیتی، کوکی httpOnly با نام `bs_session`، مهلت ۳۰ روز
- معادل Orchard: `backend/src/Modules/Banafsheh.Identity` همان قرارداد را با
  اندپوینت‌های REST در `identity/auth/*` ارائه می‌کند

### Banafsheh.Clinic
- مدل‌های نهفته: `ContentService`، `ContentDoctor` (فیلدهای سه‌زبانه:
  `*Fa/*En/*Ar`، `published`، `order`، `image`، `icon`)
- صفحات عمومی و ویرایشگر ادمین هر دو دقیقاً همین انواع را هدف می‌گیرند
- معادل Orchard: انواع محتوایی کلینیک + اندپوینت‌های `clinic/*`

### Banafsheh.Appointment
- مدل نهفته: `PanelAppointment` (کد، خدمت، پزشک، زمان شروع، مدت، قیمت، وضعیت)
  + اندپوینت عمومی نوبت‌دهی `/api/appointments`
- معادل Orchard: آیتم‌های محتوایی نوبت + اندپوینت‌های چرخه عمر
  (`appointment/appointments`، `/cancel`)

### Banafsheh.Support
- مدل‌های نهفته: `PanelMessage` (صندوق پیام بیمار)، `ContactMessage`
  (صندوق ادمین از فرم تماس عمومی)
- معادل Orchard: تیکت + سوالات متداول (`support/tickets`، `support/faq`)

### Banafsheh.Payment
- مدل نهفته: `PanelInvoice` (کد، عنوان، مبلغ، سرسید، تاریخ پرداخت، وضعیت) با
  اکشن «پرداخت» در پنل که وضعیت را تغییر می‌دهد
- معادل Orchard: فاکتورها (`payment/invoices`، `payment/invoices/{id}/pay`)

## ۴. پنل بیمار

`/{locale}/dashboard` کامپوننت `PatientPanelApp` را رندر می‌کند — یک SPA سمت
کلاینت با:

- سایدبار + نوار بالا (دسکتاپ) و Sheet کشویی (موبایل)، کاملاً RTL
- ویوها: `dashboard`، `appointments` (پیش‌رو/گذشته)، `treatment`، `invoices`،
  `messages`، `profile`، `settings`، `support`
- داده از طریق TanStack Query از `/api/panel` (GET خلاصه، POST اکشن‌ها:
  `message.read`، `invoice.pay`، `settings.update`) — در حالت نهفته متکی به
  رکورد نمونه `PanelPatient`؛ آماده اتصال به داده‌های حساب واقعی وقتی Orchard
  Identity نشست را ارائه کند

## ۵. پنل ادمین

- لایوت `AdminShell` + صفحات موجودیت از رجیستری `src/lib/admin/entities.ts`
  (اخبار، پزشکان، خدمات، گالری، پیام‌ها)
- REST عمومی: `GET/POST /api/admin/{entity}` و `GET/PATCH/DELETE
  /api/admin/{entity}/{id}` با فیلدهای مجاز سفارشی‌شده برای هر موجودیت
- ویرایشگر سه‌زبانه `content-editor.tsx` برای همه انواع محتوا
- کارت وضعیت سامانه، لایه CMS را منعکس می‌کند (قرارداد Orchard Core، نسخه
  ماژول‌ها ۱.۰.۰، تعداد محتواها، پیام‌های خوانده‌نشده)

## ۶. چندزبانی

- `next-intl` با `localePrefix: always`؛ fa لوکال پیش‌فرض
- پیام‌های هر لوکال در `src/messages/{locale}.json`؛ namespace ها:
  `meta, common, nav, theme, localeSwitcher, home, services, why, appointment,
  contact, pages, patient, admin, footer, errors, panel, auth`
- جهت با `getDirection(locale)`؛ کامپوننت‌ها از utilityهای منطقی استفاده
  می‌کنند (`ms-`، `me-`، `ps-`، `pe-`، `start-`، `end-`) تا یک مارک‌آپ واحد
  هر دو LTR و RTL را پوشش دهد
- کدهای خطای اعتبارسنجی (`AUTH_*`) در namespace `auth.errors` ترجمه می‌شوند تا
  schema ها مستقل از فریم‌ورک و زبان بمانند

## ۷. استراتژی رندر

- استاتیک (SSG): صفحه اصلی، درباره، تماس و سایر صفحات محتوا برای هر لوکال
- پویا (`force-dynamic`): همه صفحات متکی به دیتابیس (خدمات، پزشکان، گالری،
  اخبار، داشبورد، ادمین) و تمام مسیرهای `/api/*`
- خروجی `standalone` برای پایپ‌لاین دیپلوی پروداکشن

## ۸. نکات امنیتی

- اندپوینت‌های OTP/شناسه، وجود یا عدم وجود شماره/ایمیل را بیش از نیاز فلو
  لو نمی‌دهند
- موبایل ماسک‌شده (`091*****256`) تنها شکل نمایش شماره هنگام ورود با ایمیل است
- کوکی نشست: `httpOnly`، `sameSite=lax`، `secure` در پروداکشن
- هش رمز عبور: scrypt با salt اختصاصی برای هر رمز؛ مقایسه زمان-ثابت
