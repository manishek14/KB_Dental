using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Content;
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
            // Owner round (2026-12-30) — the doctor roster AND the service
            // catalog are MAINTAINED syncs: an idempotent reconciliation per
            // activation, not a first-boot-only demo fill. Existing real
            // content is reconciled (locale copy refreshed), never duplicated.
            await SyncDoctorRosterAsync();

            await SyncServiceCatalogAsync();

            await _session.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            // Never break shell activation because of seeding; the next
            // activation will retry since the checks are idempotent.
            _logger.LogError(ex, "Banafsheh.Clinic content seeding failed; will retry on next activation.");
        }
    }

    private sealed class ServiceSeed
    {
        public string TitleFa { get; set; } = string.Empty;
        public string TitleEn { get; set; } = string.Empty;
        public string TitleAr { get; set; } = string.Empty;
        public string TitleDe { get; set; } = string.Empty;
        public string DescFa { get; set; } = string.Empty;
        public string DescEn { get; set; } = string.Empty;
        public string DescAr { get; set; } = string.Empty;
        public string DescDe { get; set; } = string.Empty;
        public int DurationMinutes { get; set; }
        public decimal Price { get; set; }
        public string Icon { get; set; } = string.Empty;
        public int Order { get; set; }
    }

    /// <summary>
    /// Maintained service catalog (owner round 2026-12-30): the six real
    /// clinic services with COMPLETE fa/en/ar/de copy, reconciled by the
    /// Persian title (the stable key every deployment shares). Existing items
    /// get their ServicePart refreshed in place; missing ones are created —
    /// so German/English/Arabic copy reaches BOTH fresh and long-lived
    /// deployments without a manual migration step.
    /// </summary>
    private async Task SyncServiceCatalogAsync()
    {
        var services = new ServiceSeed[]
        {
            new ServiceSeed
            {
                TitleFa = "ترمیم زیبایی کامپوزیت",
                TitleEn = "Composite Cosmetic Bonding",
                TitleAr = "ترميم تجميلي بالكومبوزيت",
                TitleDe = "Ästhetische Komposit-Bondings",
                DescFa = "بازسازی و زیباسازی دندان با کامپوزیت‌های هم‌رنگ دندان در یک جلسه.",
                DescEn = "Tooth-colored composite restorations that reshape and brighten your smile in a single visit.",
                DescAr = "إعادة بناء وتجميل الأسنان بالكامبوزيت بلون السن في جلسة واحدة.",
                DescDe = "Zahnfarbene Komposit-Restaurationen, die Ihr Lächeln in einer einzigen Sitzung formen und aufhellen.",
                DurationMinutes = 60, Price = 2_500_000m, Icon = "composite", Order = 1,
            },
            new ServiceSeed
            {
                TitleFa = "درمان ریشه (عصب‌گیری)",
                TitleEn = "Root Canal Treatment",
                TitleAr = "علاج الجذور (علاج الأعصاب)",
                TitleDe = "Wurzelkanalbehandlung",
                DescFa = "درمان بی‌درد عصب دندان با تجهیزات روتاری و سیستم‌های پیشرفته.",
                DescEn = "Painless endodontic therapy with rotary instrumentation and modern systems.",
                DescAr = "علاج جذور بدون ألم بأجهزة دوّارة وأنظمة حديثة.",
                DescDe = "Schmerzfreie endodontische Therapie mit rotierender NiTi-Instrumentierung und modernen Systemen.",
                DurationMinutes = 90, Price = 3_800_000m, Icon = "root-canal", Order = 2,
            },
            new ServiceSeed
            {
                TitleFa = "کاشت ایمپلنت دندان",
                TitleEn = "Dental Implants",
                TitleAr = "زراعة الأسنان",
                TitleDe = "Zahnimplantate",
                DescFa = "جایگزینی دندان از دست رفته با ایمپلنت‌های سوئیسی و کره‌ای با گارانتی.",
                DescEn = "Replace missing teeth with Swiss and Korean implant systems, fully warranted.",
                DescAr = "تعويض الأسنان المفقودة بأنظمة زراعة سويسرية وكورية مع الضمان.",
                DescDe = "Fehlende Zähne dauerhaft ersetzen — mit schweizerischen und koreanischen Implantatsystemen inklusive Garantie.",
                DurationMinutes = 120, Price = 15_000_000m, Icon = "implant", Order = 3,
            },
            new ServiceSeed
            {
                TitleFa = "بلیچینگ و روشن‌سازی",
                TitleEn = "Whitening & Polishing",
                TitleAr = "تبييض وتلميع الأسنان",
                TitleDe = "Bleaching & Aufhellung",
                DescFa = "روشن‌سازی مطبوع دندان‌ها با ژل‌های حرفه‌ای و لیزر، ماندگاری بالا.",
                DescEn = "Gentle professional bleaching with office-grade gels and laser for lasting brightness.",
                DescAr = "تبييض لطيف باجل مهنية والليزر مع ثبات عالٍ للنتيجة.",
                DescDe = "Schonende professionelle Aufhellung mit Praxisgelen und Laser für langanhaltende Helligkeit.",
                DurationMinutes = 45, Price = 1_800_000m, Icon = "whitening", Order = 4,
            },
            new ServiceSeed
            {
                TitleFa = "ارتودنسی نامرئی",
                TitleEn = "Invisible Orthodontics",
                TitleAr = "تقويم الأسنان الشفاف",
                TitleDe = "Unsichtbare Zahnregulierung",
                DescFa = "اصطفاف دندان‌ها با پلاک‌های شفاف و نامرئی بدون نیاز به براکت‌های فلزی.",
                DescEn = "Clear aligner therapy that straightens teeth without metal brackets.",
                DescAr = "تقويم بالجبائر الشفافة لعلاج عدم انتظام الأسنان دون دعامات معدنية.",
                DescDe = "Zahnregulierung mit transparenten Alignern — ganz ohne sichtbare Metallbrackets.",
                DurationMinutes = 60, Price = 45_000_000m, Icon = "ortho", Order = 5,
            },
            new ServiceSeed
            {
                TitleFa = "جرم‌گیری و بروساژ",
                TitleEn = "Scaling & Polishing",
                TitleAr = "تنظيف الجير والتلميع",
                TitleDe = "Zahnsteinentfernung & Politur",
                DescFa = "پاک‌سازی کامل جرم و پلاک‌های دندانی همراه با پولیش و فلورایدتراپی.",
                DescEn = "Complete tartar and plaque removal with polishing and fluoride treatment.",
                DescAr = "إزالة كاملة للجير واللوائح مع التلميع وعلاج الفلورايد.",
                DescDe = "Gründliche Entfernung von Zahnstein und Belägen inklusive Politur und Fluoridierung.",
                DurationMinutes = 45, Price = 950_000m, Icon = "scaling", Order = 6,
            },
        };

        var existing = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Service && x.Latest)
            .ListAsync();

        var byTitleFa = new Dictionary<string, ContentItem>(StringComparer.Ordinal);
        foreach (var item in existing)
        {
            var titleFa = item.GetTextField("ServicePart", "TitleFa") ?? item.DisplayText;
            if (!string.IsNullOrWhiteSpace(titleFa) && !byTitleFa.ContainsKey(titleFa))
            {
                byTitleFa[titleFa] = item;
            }
        }

        var created = 0;
        var updated = 0;
        foreach (var seed in services)
        {
            var part = new JsonObject
            {
                ["DurationMinutes"] = new JsonObject { ["Value"] = seed.DurationMinutes },
                ["Price"] = new JsonObject { ["Value"] = seed.Price },
                ["ShortDescription"] = new JsonObject { ["Text"] = seed.DescFa },
                ["Icon"] = new JsonObject { ["Text"] = seed.Icon },
                // Full locale block — plain JSON keys, the same contract the
                // admin editor and the migration script write.
                ["TitleFa"] = seed.TitleFa,
                ["TitleEn"] = seed.TitleEn,
                ["TitleAr"] = seed.TitleAr,
                ["TitleDe"] = seed.TitleDe,
                ["DescFa"] = seed.DescFa,
                ["DescEn"] = seed.DescEn,
                ["DescAr"] = seed.DescAr,
                ["DescDe"] = seed.DescDe,
                ["Order"] = seed.Order,
                ["LegacySourceId"] = string.Empty,
            };

            if (byTitleFa.TryGetValue(seed.TitleFa, out var item))
            {
                item.DisplayText = seed.TitleFa;
                item.Content["ServicePart"] = part;
                await _contentManager.PublishAsync(item);
                updated++;
            }
            else
            {
                var fresh = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Service);
                fresh.DisplayText = seed.TitleFa;
                fresh.Content["ServicePart"] = part;
                await _contentManager.CreateAsync(fresh, VersionOptions.Published);
                created++;
            }
        }

        _logger.LogInformation(
            "Service catalog synced: {Updated} updated, {Created} created (fa/en/ar/de copy maintained)",
            updated, created);
    }

    private async Task SyncDoctorRosterAsync()
    {
        // Owner round §2B — the demo doctor roster is REPLACED by the two real
        // clinic dentists. The legacy demo items are known by their seeded
        // titles; they (and their working-hour windows) are removed once, so
        // admin-created doctors or edited copies of the real ones are never
        // touched by re-runs.
        await RemoveLegacyDemoDoctorsAsync();

        var baharehUserId = await EnsureDoctorUserAsync(
            "bahareh_yalood",
            "bahareh.yalood@gmail.com",
            ResolveSeededPassword(_configuration, "Banafsheh:Seeding:BaharehPassword"));

        var banafshehUserId = await EnsureDoctorUserAsync(
            "banafsheh_yalood",
            "banafshehyalooddbardan@gmail.com",
            ResolveSeededPassword(_configuration, "Banafsheh:Seeding:BanafshehPassword"));

        var bahareh = CreateDoctorInput(new DoctorSeed
        {
            FullName = "دکتر بهاره یالودبردن",
            FullNameEn = "Dr. Bahareh Yaloodbardan",
            FullNameAr = "د. بهاره يالودبردن",
            FullNameDe = "Dr. Bahareh Yaloodbardan",
            Specialty = "فوق تخصص / دکترای حرفه‌ای دندانپزشکی (DDS)",
            SpecialtyEn = "Sub-specialist / Professional Doctorate of Dentistry (DDS)",
            SpecialtyAr = "فوق تخصص / دكتوراة مهنية في طب الأسنان (DDS)",
            SpecialtyDe = "Subspezialistin / Doktorin der Zahnmedizin (DDS)",
            Bio = "دندانپزشک کلینیک بنفشه با ۸ سال تجربه بالینی؛ درمان‌های ترمیمی و زیبایی در مطب مشهد (بلوار فردوسی، پلاک ۲۰۳). عضویت رسمی: سازمان نظام پزشکی شماره ۱۸۰۲۴۰.",
            BioEn = "Banafsheh Dental Clinic dentist with 8 years of clinical practice; restorative and aesthetic treatments at the Mashhad clinic (Ferdowsi Blvd., No. 203). Official registration: Iranian Medical Council no. 180240.",
            BioAr = "طبيبة عيادة بنفشة لطب الأسنان بخبرة سريرية ٨ سنوات؛ علاجات ترميمية وتجميلية في عيادة مشهد (بلوار فردوسي، رقم ٢٠٣). القيد الرسمي: منظمة نظام الطب رقم ١٨٠٢٤٠.",
            BioDe = "Zahnärztin der Banafsheh-Klinik mit 8 Jahren klinischer Erfahrung; restaurative und ästhetische Behandlungen in der Klinik in Maschhad (Ferdowsi-Boulevard, Nr. 203). Offizielle Registrierung: Iranian Medical Council Nr. 180240.",
            ExperienceYears = 8,
            PhotoUrl = "/media/doctors/dr-bahareh-yaloodbardan.png",
            Slug = "bahareh-yaloodbardan",
            InstagramUrl = "https://www.instagram.com/bahar_smile_studio/",
            IrimcUrl = "https://membersearch.irimc.org/member/profile?id=5155a3fe-6278-4b38-b6cd-ff73018d467c",
            IrimcNo = "180240",
            IrimcAddress = "مشهد، بلوار فردوسی، حد فاصل چهارراه مهدی و ثمانه، پلاک ۲۰۳",
            Phone = "09156843971",
            LinkedUserId = baharehUserId,
        });
        await EnsureDoctorAsync(bahareh);

        var banafsheh = CreateDoctorInput(new DoctorSeed
        {
            FullName = "دکتر بنفشه یالودبردن",
            FullNameEn = "Dr. Banafsheh Yaloodbardan",
            FullNameAr = "د. بنفشه يالودبردن",
            FullNameDe = "Dr. Banafsheh Yaloodbardan",
            Specialty = "فوق تخصص / دکترای حرفه‌ای دندانپزشکی (DDS)",
            SpecialtyEn = "Sub-specialist / Professional Doctorate of Dentistry (DDS)",
            SpecialtyAr = "فوق تخصص / دكتوراة مهنية في طب الأسنان (DDS)",
            SpecialtyDe = "Subspezialistin / Doktorin der Zahnmedizin (DDS)",
            Bio = "دندانپزشک کلینیک بنفشه با ۶ سال تجربه بالینی؛ درمان‌های ترمیمی و زیبایی در مطب مشهد (بلوار فردوسی، پلاک ۲۰۳). صفحه اصالت: سازمان نظام پزشکی.",
            BioEn = "Banafsheh Dental Clinic dentist with 6 years of clinical practice; restorative and aesthetic treatments at the Mashhad clinic (Ferdowsi Blvd., No. 203). Authenticity page: Iranian Medical Council.",
            BioAr = "طبيبة عيادة بنفشة لطب الأسنان بخبرة سريرية ٦ سنوات؛ علاجات ترميمية وتجميلية في عيادة مشهد (بلوار فردوسي، رقم ٢٠٣). صفحة التحقق: منظمة نظام الطب.",
            BioDe = "Zahnärztin der Banafsheh-Klinik mit 6 Jahren klinischer Erfahrung; restaurative und ästhetische Behandlungen in der Klinik in Maschhad (Ferdowsi-Boulevard, Nr. 203). Authentizitätsseite: Iranian Medical Council.",
            ExperienceYears = 6,
            PhotoUrl = "/media/doctors/dr-banafsheh-yaloodbardan.png",
            Slug = "banafsheh-yaloodbardan",
            InstagramUrl = "https://www.instagram.com/banafsheh_dentist/",
            IrimcUrl = "https://membersearch.irimc.org/member/profile?id=630c552a-a813-4da6-9ce9-ebad6f7dac36",
            LinkedUserId = banafshehUserId,
        });
        await EnsureDoctorAsync(banafsheh);

        // Weekly schedules for the linked doctors so the time-slot API returns
        // real availability (Sat-Wed 09:00-17:00, Thu 09:00-13:00, Fri closed).
        if (baharehUserId is not null)
        {
            await EnsureWorkingHoursAsync(baharehUserId);
        }

        if (banafshehUserId is not null)
        {
            await EnsureWorkingHoursAsync(banafshehUserId);
        }

        _logger.LogInformation(
            "Seeded real clinic doctors (bahareh_yalood linked: {Bahareh}, banafsheh_yalood linked: {Banafsheh})",
            baharehUserId is not null, banafshehUserId is not null);
    }

    /// <summary>The four legacy demo doctors (round 7 and earlier) by title.</summary>
    private static readonly string[] LegacyDemoDoctorTitles =
    {
        "دکتر نگار موسوی",
        "دکتر امیر کریمی",
        "دکتر سارا احمدی",
        "دکتر رضا جعفری",
    };

    private async Task RemoveLegacyDemoDoctorsAsync()
    {
        var removed = 0;
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Doctor && x.Latest)
            .ListAsync();

        foreach (var item in items)
        {
            if (!LegacyDemoDoctorTitles.Contains(item.DisplayText ?? string.Empty))
            {
                continue;
            }

            var linkedUserId = item.GetUserIds("DoctorProfilePart", "LinkedUser").FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(linkedUserId))
            {
                foreach (var record in await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                    x.DoctorUserId == linkedUserId).ListAsync())
                {
                    _session.Delete(record);
                }
            }

            await _contentManager.RemoveAsync(item);
            removed++;
        }

        if (removed > 0)
        {
            await _session.SaveChangesAsync();
            _logger.LogInformation("Removed {Count} legacy demo doctor items (owner round §2B replacement)", removed);
        }
    }

    private sealed class DoctorSeed
    {
        public string FullName { get; set; } = string.Empty;
        public string FullNameEn { get; set; } = string.Empty;
        public string FullNameAr { get; set; } = string.Empty;
        // Owner round (2026-12-30) — German joins the trilingual block.
        public string FullNameDe { get; set; } = string.Empty;
        public string Specialty { get; set; } = string.Empty;
        public string SpecialtyEn { get; set; } = string.Empty;
        public string SpecialtyAr { get; set; } = string.Empty;
        public string SpecialtyDe { get; set; } = string.Empty;
        public string Bio { get; set; } = string.Empty;
        public string BioEn { get; set; } = string.Empty;
        public string BioAr { get; set; } = string.Empty;
        public string BioDe { get; set; } = string.Empty;
        public int ExperienceYears { get; set; }
        public string PhotoUrl { get; set; } = string.Empty;
        public string Slug { get; set; } = string.Empty;
        public string InstagramUrl { get; set; } = string.Empty;
        public string IrimcUrl { get; set; } = string.Empty;
        public string IrimcNo { get; set; } = string.Empty;
        public string IrimcAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string? LinkedUserId { get; set; }
    }

    private static DoctorInput CreateDoctorInput(DoctorSeed seed) => new(
        FullName: seed.FullName,
        LinkedUserId: seed.LinkedUserId,
        Specialty: seed.Specialty,
        SubSpecialty: string.Empty,
        Bio: seed.Bio,
        ExperienceYears: seed.ExperienceYears,
        PricePerVisit: null,
        PhotoUrl: seed.PhotoUrl,
        FullNameEn: seed.FullNameEn,
        FullNameAr: seed.FullNameAr,
        FullNameDe: seed.FullNameDe,
        SpecialtyEn: seed.SpecialtyEn,
        SpecialtyAr: seed.SpecialtyAr,
        SpecialtyDe: seed.SpecialtyDe,
        BioEn: seed.BioEn,
        BioAr: seed.BioAr,
        BioDe: seed.BioDe,
        Order: seed.Slug == "bahareh-yaloodbardan" ? 1 : 2,
        Published: true,
        LegacySourceId: null,
        Slug: seed.Slug,
        InstagramUrl: seed.InstagramUrl,
        IrimcUrl: seed.IrimcUrl,
        IrimcNo: seed.IrimcNo,
        IrimcAddress: seed.IrimcAddress,
        Phone: seed.Phone);

    /// <summary>
    /// Idempotent upsert keyed by the Slug marker: when several copies exist
    /// (a failed-bind boot still runs activation BEFORE Kestrel binds, so a
    /// crashed restart can seed more than once), the linked copy wins and the
    /// stale duplicates are removed — the roster self-heals on every boot.
    /// A missing slug creates the item.
    /// </summary>
    private async Task EnsureDoctorAsync(DoctorInput input)
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Doctor && x.Latest)
            .ListAsync();

        ContentItem? target = null;
        var duplicates = new List<ContentItem>();
        foreach (var item in items)
        {
            var slug = ClinicService.GetStringJsonPublic(item, "Slug");
            if (string.IsNullOrWhiteSpace(slug) || slug != input.Slug)
            {
                continue;
            }

            var linked = item.GetUserIds("DoctorProfilePart", "LinkedUser");
            var targetLinked = target is null
                ? false
                : target.GetUserIds("DoctorProfilePart", "LinkedUser").Length > 0;

            if (target is null || (linked.Length > 0 && !targetLinked))
            {
                if (target is not null)
                {
                    duplicates.Add(target);
                }
                target = item;
            }
            else
            {
                duplicates.Add(item);
            }
        }

        foreach (var stale in duplicates)
        {
            _logger.LogInformation(
                "Removing duplicate doctor item {Title} ({ItemId}) — slug {Slug} kept one copy",
                stale.DisplayText, stale.ContentItemId, input.Slug);
            await _contentManager.RemoveAsync(stale);
        }

        if (duplicates.Count > 0)
        {
            await _session.SaveChangesAsync();
        }

        if (target is null)
        {
            var item = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Doctor);
            item.DisplayText = input.FullName;
            item.Content["DoctorProfilePart"] = ClinicService.BuildDoctorPartPublic(input);
            await _contentManager.CreateAsync(item, VersionOptions.Published);
            return;
        }

        // Refresh the seeded facts on every activation (same contract as the
        // admin password sync): photos/links follow configuration.
        target.DisplayText = input.FullName;
        target.Content["DoctorProfilePart"] = ClinicService.BuildDoctorPartPublic(input);
        await _contentManager.PublishAsync(target);
        await _session.SaveChangesAsync();
    }

    /// <summary>
    /// Ensures a doctor-linked Orchard account exists AND (when an owner
    /// password is configured) that its password matches it — the same boot
    /// sync contract the CMS admin password uses in IdentitySeeder, so the
    /// owner-provided credential keeps working across deploys instead of
    /// leaving a static password behind.
    ///
    /// The hash is provisioned DIRECTLY through IPasswordHasher (not
    /// UserManager.CreateAsync(user, password)) — the same deliberate policy
    /// bypass IdentitySeeder documents for the admin account: owner-supplied
    /// staff credentials (digits-only phone-style passwords) must seed
    /// verbatim, and login still goes through the real hash checker.
    /// </summary>
    private async Task<string?> EnsureDoctorUserAsync(string userName, string email, string? password)
    {
        var created = false;
        var existing = await _userManager.FindByNameAsync(userName);
        if (existing is null)
        {
            var user = new OrchardCore.Users.Models.User
            {
                UserName = userName,
                Email = email,
                EmailConfirmed = true,
            };

            // Create WITHOUT a password (validators run on username/email
            // only); the hash is provisioned below, bypassing the policy
            // validator by design (see IdentitySeeder's class remarks).
            var create = await _userManager.CreateAsync(user);
            if (!create.Succeeded)
            {
                _logger.LogWarning(
                    "Could not seed doctor account {UserName}: {Errors}",
                    userName, string.Join("; ", create.Errors.Select(e => e.Description)));
                return null;
            }

            existing = user;
            created = true;
        }

        // Owner round §2C: the seeded password is the INITIAL credential of a
        // freshly created account only. Rewriting the hash on EVERY boot used
        // to silently revert any panel change-password (settings card) on the
        // next deploy — the requirement is the opposite: a staff rotation must
        // stick and the credential must never be static. Recovery path when a
        // password is lost: rotate the sms.env seeding key AND recreate the
        // account (or clear the hash), not a passive boot.
        if (created && !string.IsNullOrWhiteSpace(password))
        {
            var orchard = (OrchardCore.Users.Models.User)existing;
            orchard.PasswordHash = _userManager.PasswordHasher.HashPassword(orchard, password);
            var update = await _userManager.UpdateAsync(orchard);
            if (!update.Succeeded)
            {
                _logger.LogWarning(
                    "Could not sync password for doctor account {UserName}: {Errors}",
                    userName, string.Join("; ", update.Errors.Select(e => e.Description)));
            }
        }

        return (existing as OrchardCore.Users.Models.User)?.UserId ?? existing.UserName;
    }

    /// <summary>
    /// Idempotent weekly schedule for a linked doctor (Sat-Wed 09:00-17:00,
    /// Thu 09:00-13:00, Fri off) — skipped entirely when the doctor already
    /// has windows, so re-running the seeder never duplicates rows.
    /// </summary>
    private async Task EnsureWorkingHoursAsync(string doctorUserId)
    {
        var hasAny = await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
            x.DoctorUserId == doctorUserId)
            .CountAsync() > 0;
        if (hasAny)
        {
            return;
        }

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
