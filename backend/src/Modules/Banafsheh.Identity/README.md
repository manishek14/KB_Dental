# Banafsheh.Identity

ماژول هویت و حساب‌های کاربری کلینیک دندانپزشکی بنفشه (Orchard Core).

## وظایف ماژول
- ثبت‌نام و ورود بیماران
- مدیریت نقش‌ها: Patient، Dentist، Receptionist، Admin
- پروفایل بیمار و اطلاعات تماس

## ساختار پیشنهادی توسعه
- `Models/` — مدل‌ها و Partهای محتوایی
- `Controllers/` — کنترلرهای MVC و API
- `Services/` — سرویس‌های دامنه
- `Migrations/` — مهاجرت‌های دیتابیس (YesSql)
- `Views/` — ویوهای Razor

## وابستگی‌ها
- Banafsheh.Shared
- OrchardCore.Users

> این فایل صرفاً اسکلت اولیه است و در مراحل بعدی توسعه تکمیل می‌شود.
