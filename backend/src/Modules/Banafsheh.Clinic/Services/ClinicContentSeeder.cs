using Banafsheh.Clinic.Models;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using OrchardCore.ContentManagement;
using OrchardCore.ContentManagement.Records;
using OrchardCore.Environment.Shell.Removing;
using OrchardCore.Modules;
using OrchardCore.Users;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using YesSql;

namespace Banafsheh.Clinic.Services;

/// <summary>
/// Seeds demo clinic content (services, doctors, doctor accounts and weekly
/// schedules) when the tenant shell activates — ONLY when the demo seed gate
/// (<see cref="DemoSeedGuard"/>) allows it: Development by default, or an
/// explicit Banafsheh__Seeding__DemoData=true override.
///
/// Production never fabricates clinic content: if the services/doctors lists
/// are empty in Production they stay empty and the real clinic content must
/// be entered through the admin panel (or the Orchard migration script).
/// Running this as an <see cref="IModularTenantEvents"/> activation hook —
/// instead of inside a data migration — guarantees every Orchard core table
/// (ContentItemIndex, Users, roles …) already exists, regardless of
/// recipe/migration ordering. All checks are idempotent, so re-running on
/// every restart is safe.
/// </summary>
public class ClinicContentSeeder : IModularTenantEvents
{
    // SECURITY: the seeded doctor-account password is NEVER hard-coded (the
    // previous literal was leaked in a public repository and had to be
    // rotated). It comes from configuration (Banafsheh:Seeding:DoctorUserPassword
    // / env Banafsheh__Seeding__DoctorUserPassword); when unset a random
    // password is generated and intentionally not logged.
    private readonly string _doctorUserPassword;

    private readonly IContentManager _contentManager;
    private readonly ISession _session;
    private readonly UserManager<IUser> _userManager;
    private readonly Microsoft.Extensions.Configuration.IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<ClinicContentSeeder> _logger;

    public ClinicContentSeeder(
        IContentManager contentManager,
        ISession session,
        UserManager<IUser> userManager,
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<ClinicContentSeeder> logger)
    {
        _contentManager = contentManager;
        _session = session;
        _userManager = userManager;
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
        _doctorUserPassword = ResolveSeededPassword(
            configuration, "Banafsheh:Seeding:DoctorUserPassword");
    }

    /// <summary>
    /// Resolves a seeded-account password from configuration. When the key is
    /// absent a strong random password is generated instead — its value is
    /// never written to configuration or logs; set the environment variable
    /// explicitly when a known password is required for local testing.
    /// </summary>
    private static string ResolveSeededPassword(
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        string key)
    {
        var value = configuration[key];
        if (!string.IsNullOrWhiteSpace(value))
        {
            return value;
        }

        // Random fallback must satisfy Orchard's default Identity password
        // policy (digit + non-alphanumeric character required): a pure-hex
        // value would fail validation and silently leave doctors unlinked
        // (nothing bookable) on fresh setups.
        return Banafsheh.Shared.SeededPassword.Generate();
    }

    public Task ActivatingAsync() => Task.CompletedTask;

    public Task TerminatingAsync() => Task.CompletedTask;

    public Task TerminatedAsync() => Task.CompletedTask;

    public Task RemovingAsync(ShellRemovingContext context) => Task.CompletedTask;

    public async Task ActivatedAsync()
    {
        // ---- Demo seed gate (P0): production must never fabricate content.
        // Explicit override Banafsheh__Seeding__DemoData=true|false wins over
        // the environment default (Development only).
        var explicitFlag = _configuration[DemoSeedGuard.ConfigKey];
        var demoSeedingEnabled = DemoSeedGuard.IsEnabled(_configuration, _environment);
        if (!demoSeedingEnabled)
        {
            _logger.LogInformation(
                "Clinic content seeding SKIPPED: demo seed gate disabled (environment: {Environment}, " +
                    "{ConfigKey}: {ConfiguredValue}). Empty services/doctors lists are left empty — " +
                    "enter real clinic content via the admin panel or the migration script.",
                _environment.EnvironmentName,
                DemoSeedGuard.ConfigKey,
                string.IsNullOrWhiteSpace(explicitFlag) ? "(unset)" : explicitFlag);
            return;
        }

        try
        {
            var hasServices = await _session.Query<ContentItem, ContentItemIndex>(x =>
                    x.ContentType == ClinicConstants.ContentTypes.Service && x.Latest)
                .CountAsync() > 0;

            var hasDoctors = await _session.Query<ContentItem, ContentItemIndex>(x =>
                    x.ContentType == ClinicConstants.ContentTypes.Doctor && x.Latest)
                .CountAsync() > 0;

            if (hasServices && hasDoctors)
            {
                _logger.LogDebug(
                    "Clinic content seeding skipped: services and doctors already exist (demo seed gate: enabled, environment: {Environment}).",
                    _environment.EnvironmentName);
                return;
            }

            _logger.LogInformation(
                "Clinic demo content seeding STARTED (demo seed gate: enabled — {ConfigKey}={ConfiguredValue}, environment: {Environment}; " +
                    "missing: {Missing}).",
                DemoSeedGuard.ConfigKey,
                string.IsNullOrWhiteSpace(explicitFlag) ? "(unset, Development default)" : explicitFlag,
                _environment.EnvironmentName,
                (hasServices ? "" : "services ") + (hasDoctors ? "" : "doctors").Trim());

            if (!hasServices)
            {
                await SeedServicesAsync();
            }

            if (!hasDoctors)
            {
                await SeedDoctorsAsync();
            }

            await _session.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            // Never break shell activation because of seeding; the next
            // activation will retry since the checks are idempotent.
            _logger.LogError(ex, "Banafsheh.Clinic content seeding failed; will retry on next activation.");
        }
    }

    private async Task SeedServicesAsync()
    {
        var services = new (string Title, int Duration, decimal Price, string Short, string Icon)[]
        {
            ("ترمیم زیبایی کامپوزیت", 60, 2_500_000m, "بازسازی و زیباسازی دندان با کامپوزیت‌های هم‌رنگ دندان در یک جلسه.", "composite"),
            ("درمان ریشه (عصب‌گیری)", 90, 3_800_000m, "درمان بی‌درد عصب دندان با تجهیزات روتاری و سیستم‌های پیشرفته.", "root-canal"),
            ("کاشت ایمپلنت دندان", 120, 15_000_000m, "جایگزینی دندان از دست رفته با ایمپلنت‌های سوئیسی و کره‌ای با گارانتی.", "implant"),
            ("بلیچینگ و روشن‌سازی", 45, 1_800_000m, "روشن‌سازی مطبوع دندان‌ها با ژل‌های حرفه‌ای و لیزر، ماندگاری بالا.", "whitening"),
            ("ارتودنسی نامرئی", 60, 45_000_000m, "اصطفاف دندان‌ها با پلاک‌های شفاف و نامرئی بدون نیاز به براکت‌های فلزی.", "ortho"),
            ("جرم‌گیری و بروساژ", 45, 950_000m, "پاک‌سازی کامل جرم و پلاک‌های دندانی همراه با پولیش و فلورایدتراپی.", "scaling"),
        };

        foreach (var (title, duration, price, shortDescription, icon) in services)
        {
            var item = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Service);
            item.DisplayText = title;
            item.Content["ServicePart"] = new JsonObject
            {
                ["DurationMinutes"] = new JsonObject { ["Value"] = duration },
                ["Price"] = new JsonObject { ["Value"] = price },
                ["ShortDescription"] = new JsonObject { ["Text"] = shortDescription },
                ["Icon"] = new JsonObject { ["Text"] = icon },
            };

            await _contentManager.CreateAsync(item, VersionOptions.Published);
        }

        _logger.LogInformation("Seeded {Count} demo services", services.Length);
    }

    private async Task SeedDoctorsAsync()
    {
        var negarUserId = await EnsureDoctorUserAsync("dr.negar", "negar.mousavi@banafshehdentalclinic.ir");
        var amirUserId = await EnsureDoctorUserAsync("dr.amir", "amir.karimi@banafshehdentalclinic.ir");

        await CreateDoctorAsync("دکتر نگار موسوی", "ترمیمی و زیبایی", "ونیر و کامپوزیت",
            "متخصص ترمیمی و زیبایی با تمرکز بر ونیر سرامیکی و کامپوزیت؛ بیش از ۱۲ سال تجربه بالینی.",
            12, 900_000m, negarUserId);
        await CreateDoctorAsync("دکتر امیر کریمی", "ایمپلنت و جراحی فک و صورت", "ایمپلنت‌های فوری",
            "جراح و متخصص ایمپلنت دندان؛ عضو انجمن ایمپلنت‌های دندانی با ۱۵ سال سابقه جراحی.",
            15, 1_200_000m, amirUserId);
        await CreateDoctorAsync("دکتر سارا احمدی", "ارتودنسی", "ارتودنسی نامرئی",
            "ارتودنتیست با رویکرد درمان‌های نامرئی (اینویزیلاین) و اصطفاف‌کننده‌های شفاف.",
            10, 1_100_000m, null);
        await CreateDoctorAsync("دکتر رضا جعفری", "بیماری‌های دهان و لثه", "پریودانتیکس",
            "متخصص بیماری‌های دهان و لثه؛ درمان پیشرفته پریودانتیت و پیوند لثه.",
            8, 700_000m, null);

        // Weekly schedules for the linked doctors so the time-slot API returns
        // real availability (Sat-Wed 09:00-17:00, Thu 09:00-13:00, Fri closed).
        if (negarUserId is not null)
        {
            await SeedWorkingHoursAsync(negarUserId);
        }

        if (amirUserId is not null)
        {
            await SeedWorkingHoursAsync(amirUserId);
        }

        _logger.LogInformation("Seeded demo doctors (linked users: {Negar}, {Amir})", negarUserId, amirUserId);
    }

    private async Task<string?> EnsureDoctorUserAsync(string userName, string email)
    {
        var existing = await _userManager.FindByNameAsync(userName);
        if (existing is not null)
        {
            return (existing as OrchardCore.Users.Models.User)?.UserId ?? existing.UserName;
        }

        var user = new OrchardCore.Users.Models.User
        {
            UserName = userName,
            Email = email,
            EmailConfirmed = true,
        };

        var result = await _userManager.CreateAsync(user, _doctorUserPassword);
        if (!result.Succeeded)
        {
            _logger.LogWarning(
                "Could not seed doctor account {UserName}: {Errors}",
                userName, string.Join("; ", result.Errors.Select(e => e.Description)));
            return null;
        }

        return user.UserId;
    }

    private async Task CreateDoctorAsync(
        string fullName, string specialty, string subSpecialty, string bio,
        int? experienceYears, decimal? pricePerVisit, string? linkedUserId)
    {
        var item = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Doctor);
        item.DisplayText = fullName;

        var part = new JsonObject
        {
            ["Specialty"] = new JsonObject { ["Text"] = specialty },
            ["SubSpecialty"] = new JsonObject { ["Text"] = subSpecialty },
            ["Bio"] = new JsonObject { ["Text"] = bio },
            ["PhotoUrl"] = new JsonObject { ["Text"] = string.Empty },
        };

        if (experienceYears is not null)
        {
            part["ExperienceYears"] = new JsonObject { ["Value"] = experienceYears.Value };
        }

        if (pricePerVisit is not null)
        {
            part["PricePerVisit"] = new JsonObject { ["Value"] = pricePerVisit.Value };
        }

        if (!string.IsNullOrWhiteSpace(linkedUserId))
        {
            part["LinkedUser"] = new JsonObject
            {
                ["UserIds"] = new JsonArray(linkedUserId),
            };
        }

        item.Content["DoctorProfilePart"] = part;
        await _contentManager.CreateAsync(item, VersionOptions.Published);
    }

    private async Task SeedWorkingHoursAsync(string doctorUserId)
    {
        // Sunday=0 ... Saturday=6. Clinic week: Sat-Wed full day, Thu morning, Fri off.
        var windows = new (int Day, int Start, int End)[]
        {
            (6, 540, 1020),
            (0, 540, 1020),
            (1, 540, 1020),
            (2, 540, 1020),
            (3, 540, 1020),
            (4, 540, 780),
        };

        var now = DateTime.UtcNow;
        foreach (var (day, start, end) in windows)
        {
            await _session.SaveAsync(new DoctorWorkingHourRecord
            {
                DoctorUserId = doctorUserId,
                DayOfWeek = day,
                StartMinutes = start,
                EndMinutes = end,
                IsEnabled = true,
                CreatedAtUtc = now,
                UpdatedAtUtc = now,
            });
        }
    }
}
