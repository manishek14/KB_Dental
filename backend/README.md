# Banafsheh Dental Clinic — Backend (Orchard Core)

بک‌اند ماژولار کلینیک دندانپزشکی بنفشه بر پایه Orchard Core (ASP.NET Core).

## پیش‌نیازها
- .NET SDK 8 یا 9
- (اختیاری) Visual Studio 2022 / Rider / VS Code

## اجرا
```bash
dotnet restore
dotnet build
dotnet run --project src/Banafsheh.Web
```
سپس در مرورگر `https://localhost:5001` — ویزارد Setup باز می‌شود:
1. انتخاب دیتابیس (پیشنهاد: SQLite برای شروع)
2. ساخت کاربر مدیر
3. پنل مدیریت: `/admin`

## معماری
- `src/Banafsheh.Web` — میزبان CMS
- `src/Banafsheh.Shared` — ثابت‌ها و DTOهای مشترک
- `src/Modules/*` — ماژول‌های دامنه:
  - **Banafsheh.Identity** — ثبت‌نام/ورود، نقش‌ها و پروفایل بیمار
  - **Banafsheh.Clinic** — پزشکان، خدمات، بخش‌ها و شیفت‌ها
  - **Banafsheh.Appointment** — چرخه کامل رزرو نوبت
  - **Banafsheh.Support** — تیکت و پیام‌رسانی پشتیبانی
  - **Banafsheh.Payment** — فاکتور و پرداخت

## نسخه Orchard Core
از فایل `Directory.Build.props` به‌صورت مرکزی مدیریت می‌شود (`OrchardCoreVersion`).

## اتصال به فرانت‌اند
فرانت‌اند Next.js آدرس API را از متغیر محیطی `NEXT_PUBLIC_API_BASE_URL` می‌خواند؛ کنترلرهای API ماژول‌ها در مسیر `/api/*` در دسترس قرار می‌گیرند.
