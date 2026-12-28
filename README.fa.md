# کلینیک دندان‌پزشکی بنفشه — banafshehdentalclinic.ir

وب‌سایت لوکس چندزبانه + پنل بیمار + پنل ادمین برای کلینیک دندان‌پزشکی بنفشه، ساخته‌شده با **Next.js 16 (App Router)** در فرانت‌اند و **Orchard Core (.NET 8)** به‌عنوان پلتفرم بک‌اند.

**زبان‌ها:** فارسی (`fa`، پیش‌فرض، RTL) · English (`en`) · العربية (`ar`)

---

## ۱. شروع سریع

پیش‌نیازها: **Node.js >= 20**، **pnpm** (نسخه‌ی دقیق در `package.json > packageManager` مهار شده؛
یک‌بار `corepack enable` را اجرا کنید تا همه‌جا همان نسخه فعال شود)، و **SDK ‌NET 8.**
فقط اگر می‌خواهید بک‌اند Orchard Core را اجرا کنید.

```bash
corepack enable          # یک‌بار: فعال‌سازی نسخه pnpm مهارشده در package.json
pnpm install             # نصب وابستگی‌ها (lockfile قفل‌شده؛ ساخت خودکار Prisma Client)
copy .env.example .env   # سپس مقادیر مستند‌شده در آن را پر کنید
node scripts/db-migrate.mjs  # اعمال مایگریشن‌های Drizzle (فقط افزایشی)
pnpm run dev             # اجرای سرور توسعه روی http://localhost:3000
pnpm run lint            # ESLint
```

فایل دیتابیس SQLite در مسیر `db/custom.db` قرار دارد (محتوای نمونه seed شده؛
خود فایل در git-ignore است و در اولین اجرای مایگریشن ساخته می‌شود).
`DATABASE_URL` از متغیرهای محیطی خوانده می‌شود؛ `.env.example` تک‌تک متغیرهای
لازم را مستند می‌کند.

## ۲. پشته فناوری

| لایه | فناوری |
|---|---|
| فریم‌ورک | Next.js 16 · App Router · TypeScript 5 |
| استایل | Tailwind CSS 4 · shadcn/ui (New York) · آیکون‌های Lucide |
| چندزبانی / RTL | next-intl (fa / en / ar، پیشوند اجباری لوکال) |
| مدیریت state | Zustand (رابط پنل) · TanStack Query (state سمت سرور) |
| لایه داده | Prisma ORM + SQLite (مدل‌های `Content*`، `Panel*`، `Auth*`) |
| احراز هویت | فلو اختصاصی Banafsheh.Identity: OTP + رمز عبور (scrypt)، نشست کوکی httpOnly |
| پلتفرم بک‌اند | راه‌حل Orchard Core 2.1.0 (`backend/`) |
| انیمیشن | Framer Motion |

## ۳. مسیرها

### عمومی (سایت لوکس)
| مسیر | توضیح |
|---|---|
| `/fa` `/en` `/ar` | صفحه اصلی — اسلایدر Hero، خدمات، پزشکان، گالری، نظرات، نوبت‌دهی، تماس |
| `/{locale}/services` | فهرست خدمات (از `ContentService`) |
| `/{locale}/doctors` | پزشکان (از `ContentDoctor`) |
| `/{locale}/gallery` | نمونه‌کارهای قبل/بعد (از `ContentGallery`) |
| `/{locale}/news` · `/news/{slug}` | اخبار و رویدادها (از `ContentArticle`) |
| `/{locale}/about` | درباره کلینیک |
| `/{locale}/contact` | تماس + فرم (ذخیره در صندوق ادمین) |

### احراز هویت (جدید در این به‌روزرسانی)
| مسیر | توضیح |
|---|---|
| `/{locale}/login` | ورود با شناسه یکتا: ایمیل **یا** موبایل، با رمز عبور **یا** OTP |
| `/{locale}/register` | ثبت‌نام دومرحله‌ای: اطلاعات → تأیید OTP موبایل |

### پنل بیمار
| مسیر | توضیح |
|---|---|
| `/{locale}/dashboard` | پنل کامل بیمار: داشبورد، نوبت‌ها (پیش‌رو + گذشته)، طرح درمان، پرداخت‌ها و فاکتورها، پیام‌ها، پروفایل، تنظیمات، پشتیبانی |

### پنل ادمین
| مسیر | توضیح |
|---|---|
| `/{locale}/admin` | داشبورد + مدیریت محتوا (اخبار، پزشکان، خدمات، گالری، پیام‌ها) با ویرایشگر سه‌زبانه |

## ۴. احراز هویت (Banafsheh.Identity)

فلوها به‌صورت کامل پیاده‌سازی شده‌اند (API + رابط کاربری + اعتبارسنجی Zod + ترجمه fa/en/ar):

- **ثبت‌نام — دومرحله‌ای**
  1. اطلاعات: نام و نام خانوادگی، **موبایل (الزامی)**، ایمیل (اختیاری)، رمز عبور + تکرار.
  2. تأیید موبایل: کد ۶ رقمی (تأیید خودکار، ارسال دوباره با تأخیر ۶۰ ثانیه).
- **ورود — شناسه یکتا** که به‌صورت خودکار ایمیل یا موبایل را تشخیص می‌دهد:
  - روش **رمز عبور** (هش scrypt، مقایسه زمان-ثابت).
  - روش **OTP** (کد ۶ رقمی، مهلت ۳ دقیقه، قفل بعد از ۵ تلاش).
  - هنگام ورود با **ایمیل**، مقصد کد به‌صورت **ماسک‌شده** نمایش داده می‌شود (`091*****256`) — شماره کامل هرگز فاش نمی‌شود.
- نشست‌ها: توکن ۲۵۶ بیتی در کوکی httpOnly (`bs_session`)، مهلت ۳۰ روز، ذخیره در `AuthSession`.

### API احراز هویت (قرارداد ماژول Orchard «Banafsheh.Identity»)

| اندپوینت | عملکرد |
|---|---|
| `POST /api/auth/register` | ساخت حساب (مرحله ۱) + صدور OTP |
| `POST /api/auth/identify` | تشخیص ایمیل/موبایل پشت شناسه ورود |
| `POST /api/auth/login` | ورود با رمز عبور |
| `POST /api/auth/otp/send` | صدور OTP (با هدف `login` یا `register`) |
| `POST /api/auth/otp/verify` | تأیید OTP → ساخت نشست (برای ثبت‌نام، موبایل تأیید می‌شود) |
| `GET /api/auth/me` | کاربر فعلی نشست |
| `POST /api/auth/logout` | نابودی نشست |

> **حالت آزمایشی:** تا زمانی که درگاه SMS تنظیم نشده باشد (متغیر محیطی `SMS_PROVIDER`)،
> اندپوینت‌های OTP کد صادرشده را به‌صورت `devCode` برمی‌گردانند تا فلوها قابل تست باشند.
> با تنظیم درگاه، این فیلد بدون هیچ تغییر دیگری حذف می‌شود.

## ۵. یکپارچگی با Orchard Core

راه‌حل واقعی Orchard Core در پوشه `backend/` موجود است:

```
backend/
├── Banafsheh.sln                  # راه‌حل .NET 8 با Orchard Core 2.1.0
├── Directory.Build.props          # نسخه مرکزی Orchard + تنظیمات مشترک
├── src/
│   ├── Banafsheh.Web/             # هاست Orchard (Program.cs، Startup)
│   ├── Banafsheh.Shared/          # ثابت‌ها و ابزارهای مشترک
│   └── Modules/
│       ├── Banafsheh.Identity/    # احراز هویت: OTP + رمز، نشست‌ها، RBAC
│       ├── Banafsheh.Clinic/      # انواع محتوایی خدمات، پزشکان، برنامه
│       ├── Banafsheh.Appointment/ # نوبت‌دهی + چرخه عمر نوبت
│       ├── Banafsheh.Support/     # تیکت/سوالات متداول
│       └── Banafsheh.Payment/     # فاکتورها + پرداخت‌ها
```

**دو حالت یکپارچگی از ابتدا پشتیبانی می‌شود** (`src/lib/api/client.ts`):

1. **لایه داده نهفتهٔ هم‌راستا با Orchard (فعلی، پیش‌فرض).** سرور Next.js محتوا را
   با Prisma در SQLite نگه می‌دارد و انواع محتوایی آن آینه‌ای ۱:۱ از ماژول‌های
   Orchard است (`ContentService`، `ContentDoctor`، `ContentArticle`،
   `ContentGallery`) — پنل ادمین دقیقاً همین انواع را مدیریت می‌کند. به این ترتیب
   سایت بدون اجرای پروسه .NET کاملاً کار می‌کند.
2. **REST زندهٔ Orchard (فقط یک متغیر محیطی).** هاست Orchard را اجرا کنید و
   `NEXT_PUBLIC_API_BASE_URL=https://<orchard-host>` تنظیم کنید — سپس `apiFetch`
   درخواست‌ها را به اندپوینت‌های ماژول‌ها در `src/lib/api/endpoints.ts`
   (`identity/auth/*`، `clinic/*`، `appointment/*`، `support/*`، `payment/*`)
   هدایت می‌کند.

برای اجرای Orchard روی هر سیستمی با SDK دات‌نت ۸:

```bash
cd backend
dotnet build            # restore + build همه پروژه‌ها
dotnet run --project src/Banafsheh.Web
```

> سندباکس توسعه، SDK دات‌نت ندارد؛ بنابراین هاست Orchard **اینجا اجرا نشده**،
> اما روی محیط استاندارد .NET 8 بیلد و اجرا می‌شود. اپ Next.js با لایه دادهٔ
> نهفته به‌طور کامل تست شده و کلاینت REST برای حالت ۲ آماده و وصل است.

## ۶. RBAC

نقش‌ها در `SessionUser.roles` و ماژول Orchard Identity مدل‌سازی شده‌اند:
`SuperAdmin`، `Admin`، `ContentManager`، `Patient`. در حالت نهفتهٔ فعلی، فلو
احراز هویت نشست با نقش `Patient` می‌سازد؛ نقش‌های کارکنان در سطح ماژول Orchard
وقتی حالت ۲ فعال شود اعمال می‌شوند.

## ۷. دیپلوی

- بیلد پروداکشن: `pnpm run build` (خروجی `standalone` در Next.js؛ اسکریپت بیلد با یک
  کمکی Node مستقل از پلتفرم — `scripts/copy-standalone-assets.mjs` — فایل‌های
  static/public را داخل باندل standalone کپی می‌کند).
- پایپ‌لاین دیپلوی سندباکس (`.zscripts/`) بستهٔ `next-service-dist` + فایل‌های
  استاتیک + دیتابیس SQLite را آماده و پشت Caddy اجرا می‌کند.
- همه مسیرهای دادهٔ پویا `force-dynamic` هستند و فایل SQLite همراه بسته ارسال
  می‌شود تا سایت در استارت سرد هم محتوای واقعی سرو کند.

### داکر (سه کانتینر)

کل پشته کانتینری شده است — فرانت‌اند Next.js، بک‌اند Orchard Core و یک گیت‌وی
Caddy که مسیر `/orchard/*` را به بک‌اند می‌فرستد:

```bash
docker compose up --build
```

| سرویس     | ایمیج پایه                | پورت          | نقش                              |
| --------- | ------------------------- | ------------- | -------------------------------- |
| `web`     | `node:22-alpine` (pnpm)   | ۳۰۰۰ داخلی    | سایت Next.js + مسیرهای پنل/API   |
| `orchard` | `dotnet/sdk` → `aspnet:8` | ۳۰۰۵ داخلی    | REST API و پنل ادمین Orchard     |
| `caddy`   | `caddy:2-alpine`          | ۸۰۸۰ → ۸۰     | نقطه ورود واحد / ریورس پراکسی    |

- فرانت‌اند: <http://localhost:8080>
- پنل ادمین Orchard: <http://localhost:8080/orchard/Admin> — گذرواژه مدیر در
  اولین راه‌اندازی خودکار (AutoSetup) از متغیر محیطی
  `OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword` خوانده می‌شود
  (نمونه در `.env.example`)؛ هیچ گذرواژه‌ای در این مخزن هاردکد نشده است.
- داده‌ها در والیوم‌های نام‌دار `web-db` (SQLite) و `orchard-data`
  (`App_Data` در Orchard) ذخیره می‌شوند؛ ورود سرویس وب از هوک مایگریشن Drizzle
  (`src/instrumentation.ts`) می‌گذرد که فقط مایگریشن‌های در انتظارِ افزایشی را
  اعمال می‌کند — بدون بازسازی هر بوت.
- فایل‌های حساس/اجرایی (`.env`، `db/*.db`، `.dotnet`، `backend/publish-*`،
  `download/`، `upload/`، `tool-results/`) در گیت نادیده گرفته شده و از کانتکست
  بیلد داکر خارج‌اند؛ در صورت نیاز `.env.example` را به `.env` کپی کنید.

## ۸. سیستم طراحی

- رنگ‌ها: سبز تیره `#0B3D2E` + طلایی `#D4AF37` (توکن‌های روشن/تیره در
  `src/styles/globals.css`).
- تایپوگرافی: Dana (فارسی) با fallback برای هر لوکال.
- RTL کامل با ویژگی‌های منطقی CSS (`ms-*`، `pe-*`، `start/end`).
  - اجزای مشترک: `text-gradient-gold`، `shadow-gold`، `rounded-card`،
    انیمیشن‌های اسکرول `Reveal`.

## ۹. مستندات

- `README.md` — نسخه انگلیسی این فایل.
- `docs/ARCHITECTURE.md` / `docs/ARCHITECTURE.fa.md` — معماری ماژول‌ها و مدل داده.
- `docs/API.md` / `docs/API.fa.md` — مرجع کامل API.
- `backend/README.md` + README هر ماژول — راه‌حل Orchard.
