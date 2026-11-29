# Banafsheh.Web

میزبان (Host) سایت کلینیک دندانپزشکی بنفشه روی Orchard Core.

## اجرا
```bash
dotnet restore
dotnet run --project src/Banafsheh.Web
```
در اولین اجرا، ویزارد راه‌اندازی Orchard نمایش داده می‌شود (انتخاب دیتابیس SQLite و ساخت کاربر مدیر). پنل مدیریت: `/admin`

## ماژول‌ها
تمام ماژول‌های `src/Modules/*` به‌صورت ProjectReference به این پروژه وصل شده‌اند و به‌طور خودکار کشف و لود می‌شوند.
