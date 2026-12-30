using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Content;
using Microsoft.AspNetCore.Identity;
using System.Text.Json.Nodes;
using OrchardCore.ContentManagement;
using OrchardCore.ContentManagement.Records;
using OrchardCore.Users;
using YesSql;

namespace Banafsheh.Clinic.Services;

/// <summary>CRUD + queries for clinic services, doctors and working hours.</summary>
public interface IClinicService
{
    Task<IReadOnlyList<ServiceDto>> GetServicesAsync();

    /// <summary>Admin variant: includes drafts/unpublished items (ManageClinic callers).</summary>
    Task<IReadOnlyList<ServiceDto>> GetServicesAdminAsync();

    Task<ServiceDto?> GetServiceAsync(string contentItemId);

    Task<ServiceDto> CreateServiceAsync(ServiceInput input);

    Task<ServiceDto?> UpdateServiceAsync(string contentItemId, ServiceInput input);

    Task<bool> DeleteServiceAsync(string contentItemId);

    Task<IReadOnlyList<DoctorDto>> GetDoctorsAsync();

    /// <summary>Admin variant: includes drafts/unpublished items (ManageClinic callers).</summary>
    Task<IReadOnlyList<DoctorDto>> GetDoctorsAdminAsync();

    Task<DoctorDto?> GetDoctorAsync(string contentItemId);

    Task<DoctorDto> CreateDoctorAsync(DoctorInput input);

    Task<DoctorDto?> UpdateDoctorAsync(string contentItemId, DoctorInput input);

    Task<bool> DeleteDoctorAsync(string contentItemId);

    /// <summary>
    /// Validates that a LinkedUserId references a REAL Orchard user account.
    /// Empty/null values are valid (doctor intentionally unlinked).
    /// </summary>
    Task<bool> ValidateLinkedUserAsync(string? linkedUserId);

    Task<IReadOnlyList<WorkingHourDto>> GetWorkingHoursAsync(string doctorUserId);

    Task<IReadOnlyList<WorkingHourDto>> UpsertWorkingHoursAsync(string doctorUserId, IReadOnlyList<WorkingHourDto> hours);
}

public class ClinicService : IClinicService
{
    private readonly ISession _session;
    private readonly IContentManager _contentManager;
    private readonly UserManager<IUser> _userManager;

    public ClinicService(ISession session, IContentManager contentManager, UserManager<IUser> userManager)
    {
        _session = session;
        _contentManager = contentManager;
        _userManager = userManager;
    }

    // ----- Services -----

    public async Task<IReadOnlyList<ServiceDto>> GetServicesAsync()
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Service && x.Published && x.Latest)
            .OrderByDescending(x => x.CreatedUtc)
            .ListAsync();

        return SortServices(items.Select(MapService).ToList());
    }

    public async Task<IReadOnlyList<ServiceDto>> GetServicesAdminAsync()
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Service && x.Latest)
            .OrderByDescending(x => x.CreatedUtc)
            .ListAsync();

        // Includes drafts/unpublished items — admin list only (audit §3:
        // Published/Draft state must be explicit and manageable).
        return SortServices(items.Select(MapService).ToList());
    }

    private static List<ServiceDto> SortServices(List<ServiceDto> services) =>
        services.OrderBy(s => s.Order ?? int.MaxValue).ToList();

    public async Task<ServiceDto?> GetServiceAsync(string contentItemId)
    {
        var item = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Service &&
                x.ContentItemId == contentItemId && x.Published && x.Latest)
            .FirstOrDefaultAsync();

        return item is null ? null : MapService(item);
    }

    public async Task<ServiceDto> CreateServiceAsync(ServiceInput input)
    {
        var item = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Service);
        item.DisplayText = input.Title;
        item.Content["ServicePart"] = BuildServicePart(input);

        await _contentManager.CreateAsync(
            item,
            input.Published ? VersionOptions.Published : VersionOptions.Draft);
        await _session.SaveChangesAsync();

        return MapService(item);
    }

    public async Task<ServiceDto?> UpdateServiceAsync(string contentItemId, ServiceInput input)
    {
        var item = await GetContentItemAsync(ClinicConstants.ContentTypes.Service, contentItemId);
        if (item is null)
        {
            return null;
        }

        item.DisplayText = input.Title;
        item.Content["ServicePart"] = BuildServicePart(input);

        await ApplyPublishStateAsync(item, input.Published);
        await _session.SaveChangesAsync();

        return MapService(item);
    }

    public async Task<bool> DeleteServiceAsync(string contentItemId)
    {
        var item = await GetContentItemAsync(ClinicConstants.ContentTypes.Service, contentItemId);
        if (item is null)
        {
            return false;
        }

        await _contentManager.RemoveAsync(item);
        await _session.SaveChangesAsync();
        return true;
    }

    // ----- Doctors -----

    public async Task<IReadOnlyList<DoctorDto>> GetDoctorsAsync()
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Doctor && x.Published && x.Latest)
            .OrderByDescending(x => x.CreatedUtc)
            .ListAsync();

        return SortDoctors(items.Select(MapDoctor).ToList());
    }

    public async Task<IReadOnlyList<DoctorDto>> GetDoctorsAdminAsync()
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Doctor && x.Latest)
            .OrderByDescending(x => x.CreatedUtc)
            .ListAsync();

        return SortDoctors(items.Select(MapDoctor).ToList());
    }

    private static List<DoctorDto> SortDoctors(List<DoctorDto> doctors) =>
        doctors.OrderBy(d => d.Order ?? int.MaxValue).ToList();

    public async Task<DoctorDto?> GetDoctorAsync(string contentItemId)
    {
        var item = await GetContentItemAsync(ClinicConstants.ContentTypes.Doctor, contentItemId);
        return item is null ? null : MapDoctor(item);
    }

    public async Task<DoctorDto> CreateDoctorAsync(DoctorInput input)
    {
        var item = await _contentManager.NewAsync(ClinicConstants.ContentTypes.Doctor);
        item.DisplayText = input.FullName;
        item.Content["DoctorProfilePart"] = BuildDoctorPart(input);

        await _contentManager.CreateAsync(
            item,
            input.Published ? VersionOptions.Published : VersionOptions.Draft);
        await _session.SaveChangesAsync();

        return MapDoctor(item);
    }

    public async Task<DoctorDto?> UpdateDoctorAsync(string contentItemId, DoctorInput input)
    {
        var item = await GetContentItemAsync(ClinicConstants.ContentTypes.Doctor, contentItemId);
        if (item is null)
        {
            return null;
        }

        // Owner round §2B — the admin editor does not send the doctor-detail
        // metadata yet; null inputs coalesce with the stored values so an
        // edit never wipes the seeded Instagram/IRIMC/slug/phone data.
        input = input with
        {
            Slug = Coalesce(item, "Slug", input.Slug),
            InstagramUrl = Coalesce(item, "InstagramUrl", input.InstagramUrl),
            IrimcUrl = Coalesce(item, "IrimcUrl", input.IrimcUrl),
            IrimcNo = Coalesce(item, "IrimcNo", input.IrimcNo),
            IrimcAddress = Coalesce(item, "IrimcAddress", input.IrimcAddress),
            Phone = Coalesce(item, "Phone", input.Phone),
        };

        item.DisplayText = input.FullName;
        item.Content["DoctorProfilePart"] = BuildDoctorPart(input);

        await ApplyPublishStateAsync(item, input.Published);
        await _session.SaveChangesAsync();

        return MapDoctor(item);
    }

    /// <summary>Returns the stored plain-JSON value when the incoming one is null/blank.</summary>
    private static string? Coalesce(ContentItem item, string key, string? incoming)
    {
        return string.IsNullOrWhiteSpace(incoming) ? GetStringJson(item, "DoctorProfilePart", key) : incoming;
    }

    /// <summary>Public access for the ClinicContentSeeder's doctor upsert (same assembly).</summary>
    public static JsonObject BuildDoctorPartPublic(DoctorInput input) => BuildDoctorPart(input);

    /// <summary>Reads a DoctorProfilePart plain-JSON key for the seeder's slug match.</summary>
    public static string? GetStringJsonPublic(ContentItem item, string key)
        => GetStringJson(item, "DoctorProfilePart", key);

    public async Task<bool> DeleteDoctorAsync(string contentItemId)
    {
        var item = await GetContentItemAsync(ClinicConstants.ContentTypes.Doctor, contentItemId);
        if (item is null)
        {
            return false;
        }

        await _contentManager.RemoveAsync(item);
        await _session.SaveChangesAsync();
        return true;
    }

    /// <summary>
    /// LinkedUserId is a foreign key to an Orchard user account — it decides
    /// whether the doctor is bookable, so an arbitrary string must never be
    /// persisted. Verified against UserManager; null/empty means "unlinked"
    /// and is valid.
    /// </summary>
    public async Task<bool> ValidateLinkedUserAsync(string? linkedUserId)
    {
        if (string.IsNullOrWhiteSpace(linkedUserId))
        {
            return true;
        }

        var user = await _userManager.FindByIdAsync(linkedUserId.Trim());
        return user is not null;
    }

    // ----- Working hours -----

    public async Task<IReadOnlyList<WorkingHourDto>> GetWorkingHoursAsync(string doctorUserId)
    {
        var records = await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId)
            .ListAsync();

        return records
            .OrderBy(r => r.DayOfWeek).ThenBy(r => r.StartMinutes)
            .Select(r => new WorkingHourDto(r.DayOfWeek, r.StartMinutes, r.EndMinutes, r.IsEnabled))
            .ToList();
    }

    public async Task<IReadOnlyList<WorkingHourDto>> UpsertWorkingHoursAsync(
        string doctorUserId, IReadOnlyList<WorkingHourDto> hours)
    {
        foreach (var hour in hours)
        {
            if (hour.DayOfWeek is < 0 or > 6)
            {
                throw new InvalidOperationException("invalid_day_of_week");
            }

            if (hour.StartMinutes < 0 || hour.EndMinutes > 1440 || hour.StartMinutes >= hour.EndMinutes)
            {
                throw new InvalidOperationException("invalid_time_range");
            }
        }

        var existing = await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId)
            .ListAsync();

        foreach (var record in existing)
        {
            _session.Delete(record);
        }

        var now = DateTime.UtcNow;
        foreach (var hour in hours)
        {
            await _session.SaveAsync(new DoctorWorkingHourRecord
            {
                DoctorUserId = doctorUserId,
                DayOfWeek = hour.DayOfWeek,
                StartMinutes = hour.StartMinutes,
                EndMinutes = hour.EndMinutes,
                IsEnabled = hour.IsEnabled,
                CreatedAtUtc = now,
                UpdatedAtUtc = now,
            });
        }

        await _session.SaveChangesAsync();

        return hours
            .OrderBy(h => h.DayOfWeek).ThenBy(h => h.StartMinutes)
            .ToList();
    }

    // ----- helpers -----

    /// <summary>
    /// Publishes or unpublishes a content item per the admin's Published flag
    /// (audit §3: explicit Published/Draft management). The item fetched is the
    /// Latest version, so PublishAsync publishes the edited draft and
    /// UnpublishAsync withdraws the public version while keeping the draft.
    /// </summary>
    private async Task ApplyPublishStateAsync(ContentItem item, bool published)
    {
        if (published)
        {
            await _contentManager.PublishAsync(item);
        }
        else
        {
            await _contentManager.UnpublishAsync(item);
        }
    }

    private async Task<ContentItem?> GetContentItemAsync(string contentType, string contentItemId) =>
        await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == contentType &&
                x.ContentItemId == contentItemId && x.Latest)
            .FirstOrDefaultAsync();

    private static JsonObject BuildServicePart(ServiceInput input) => new()
    {
        ["DurationMinutes"] = new JsonObject { ["Value"] = input.DurationMinutes },
        ["Price"] = new JsonObject { ["Value"] = input.Price },
        ["ShortDescription"] = new JsonObject { ["Text"] = input.ShortDescription ?? string.Empty },
        ["Icon"] = new JsonObject { ["Text"] = input.Icon ?? string.Empty },

        // Trilingual + German + ordering metadata stored as plain JSON keys
        // (no content definition changes required; legacy items without them
        // fall back to DisplayText / ShortDescription when mapped).
        ["TitleFa"] = input.Title,
        ["TitleEn"] = input.TitleEn ?? string.Empty,
        ["TitleAr"] = input.TitleAr ?? string.Empty,
        ["TitleDe"] = input.TitleDe ?? string.Empty,
        ["DescFa"] = input.ShortDescription ?? string.Empty,
        ["DescEn"] = input.ShortDescriptionEn ?? string.Empty,
        ["DescAr"] = input.ShortDescriptionAr ?? string.Empty,
        ["DescDe"] = input.ShortDescriptionDe ?? string.Empty,
        ["Order"] = input.Order,

        // Stable id of the SOURCE record (e.g. the legacy Prisma ContentService
        // slug) written by the migration script — re-running the migration
        // detects already-migrated records by this id instead of guessing by
        // title, so no duplicate items are ever created.
        ["LegacySourceId"] = input.LegacySourceId ?? string.Empty,
    };

    private static JsonObject BuildDoctorPart(DoctorInput input)
    {
        var part = new JsonObject
        {
            ["Specialty"] = new JsonObject { ["Text"] = input.Specialty ?? string.Empty },
            ["SubSpecialty"] = new JsonObject { ["Text"] = input.SubSpecialty ?? string.Empty },
            ["Bio"] = new JsonObject { ["Text"] = input.Bio ?? string.Empty },
            ["PhotoUrl"] = new JsonObject { ["Text"] = input.PhotoUrl ?? string.Empty },

            ["NameFa"] = input.FullName,
            ["NameEn"] = input.FullNameEn ?? string.Empty,
            ["NameAr"] = input.FullNameAr ?? string.Empty,
            ["NameDe"] = input.FullNameDe ?? string.Empty,
            ["SpecialtyFa"] = input.Specialty ?? string.Empty,
            ["SpecialtyEn"] = input.SpecialtyEn ?? string.Empty,
            ["SpecialtyAr"] = input.SpecialtyAr ?? string.Empty,
            ["SpecialtyDe"] = input.SpecialtyDe ?? string.Empty,
            ["BioFa"] = input.Bio ?? string.Empty,
            ["BioEn"] = input.BioEn ?? string.Empty,
            ["BioAr"] = input.BioAr ?? string.Empty,
            ["BioDe"] = input.BioDe ?? string.Empty,
            ["Order"] = input.Order,
        };

        if (input.ExperienceYears is not null)
        {
            part["ExperienceYears"] = new JsonObject { ["Value"] = input.ExperienceYears.Value };
        }

        if (input.PricePerVisit is not null)
        {
            part["PricePerVisit"] = new JsonObject { ["Value"] = input.PricePerVisit.Value };
        }

        // ALWAYS write the LinkedUser node: an empty LinkedUserId must CLEAR a
        // previously linked account (before this fix the link survived an
        // update that tried to remove it, leaving a ghost bookable doctor).
        part["LinkedUser"] = new JsonObject
        {
            ["UserIds"] = string.IsNullOrWhiteSpace(input.LinkedUserId)
                ? new JsonArray()
                : new JsonArray(input.LinkedUserId),
        };

        // Stable id of the SOURCE record (legacy Prisma ContentDoctor slug) —
        // see BuildServicePart; makes the migration idempotent.
        part["LegacySourceId"] = input.LegacySourceId ?? string.Empty;

        // Owner round §2B — public doctor-detail metadata (plain JSON keys).
        part["Slug"] = input.Slug ?? string.Empty;
        part["InstagramUrl"] = input.InstagramUrl ?? string.Empty;
        part["IrimcUrl"] = input.IrimcUrl ?? string.Empty;
        part["IrimcNo"] = input.IrimcNo ?? string.Empty;
        part["IrimcAddress"] = input.IrimcAddress ?? string.Empty;
        part["Phone"] = input.Phone ?? string.Empty;

        return part;
    }

    /// <summary>Reads a plain-JSON integer (e.g. Order) written without a field wrapper.</summary>
    private static int? GetIntJson(ContentItem item, string part, string key)
    {
        var obj = GetPartJsonObject(item, part);
        if (obj is not null &&
            obj.TryGetPropertyValue(key, out var node) &&
            node is JsonValue value &&
            value.TryGetValue<int>(out var parsed))
        {
            return parsed;
        }

        return null;
    }

    /// <summary>Reads a plain-JSON string (e.g. LegacySourceId) written without a field wrapper.</summary>
    private static string? GetStringJson(ContentItem item, string part, string key)
    {
        var obj = GetPartJsonObject(item, part);
        if (obj is not null &&
            obj.TryGetPropertyValue(key, out var node) &&
            node is JsonValue value &&
            value.TryGetValue<string>(out var parsed) &&
            !string.IsNullOrWhiteSpace(parsed))
        {
            return parsed;
        }

        return null;
    }

    /// <summary>
    /// The part JSON as a real JsonObject. ContentItem.Content is Orchard's
    /// DYNAMIC facade — indexing it directly yields JsonDynamic* wrappers that
    /// fail `is JsonObject` patterns (the bug that silently nulled every
    /// plain-JSON read); the explicit cast below is what Orchard's own
    /// helpers and BanafshehContentExtensions use.
    /// </summary>
    private static JsonObject? GetPartJsonObject(ContentItem item, string part)
    {
        JsonObject? data;
        try
        {
            data = (JsonObject?)item.Content;
        }
        catch
        {
            return null;
        }

        return data is not null && data.TryGetPropertyValue(part, out var partNode)
            ? partNode as JsonObject
            : null;
    }

    private static ServiceDto MapService(ContentItem item) => new(
        ContentItemId: item.ContentItemId,
        Title: item.DisplayText ?? string.Empty,
        DurationMinutes: item.GetIntField("ServicePart", "DurationMinutes"),
        Price: item.GetNumericField("ServicePart", "Price"),
        ShortDescription: item.GetTextField("ServicePart", "ShortDescription"),
        Icon: item.GetTextField("ServicePart", "Icon"),
        TitleFa: item.GetTextField("ServicePart", "TitleFa") ?? item.DisplayText,
        TitleEn: item.GetTextField("ServicePart", "TitleEn"),
        TitleAr: item.GetTextField("ServicePart", "TitleAr"),
        TitleDe: item.GetTextField("ServicePart", "TitleDe"),
        DescFa: item.GetTextField("ServicePart", "DescFa") ?? item.GetTextField("ServicePart", "ShortDescription"),
        DescEn: item.GetTextField("ServicePart", "DescEn"),
        DescAr: item.GetTextField("ServicePart", "DescAr"),
        DescDe: item.GetTextField("ServicePart", "DescDe"),
        Order: GetIntJson(item, "ServicePart", "Order"),
        Published: item.Published,
        LegacySourceId: GetStringJson(item, "ServicePart", "LegacySourceId"));

    private static DoctorDto MapDoctor(ContentItem item) => new(
        ContentItemId: item.ContentItemId,
        DoctorUserId: item.GetUserIds("DoctorProfilePart", "LinkedUser").FirstOrDefault(),
        FullName: item.DisplayText ?? string.Empty,
        Specialty: item.GetTextField("DoctorProfilePart", "Specialty"),
        SubSpecialty: item.GetTextField("DoctorProfilePart", "SubSpecialty"),
        Bio: item.GetTextField("DoctorProfilePart", "Bio"),
        ExperienceYears: item.GetIntField("DoctorProfilePart", "ExperienceYears"),
        PricePerVisit: item.GetNumericField("DoctorProfilePart", "PricePerVisit"),
        PhotoUrl: item.GetTextField("DoctorProfilePart", "PhotoUrl"),
        NameFa: item.GetTextField("DoctorProfilePart", "NameFa") ?? item.DisplayText,
        NameEn: item.GetTextField("DoctorProfilePart", "NameEn"),
        NameAr: item.GetTextField("DoctorProfilePart", "NameAr"),
        NameDe: item.GetTextField("DoctorProfilePart", "NameDe"),
        SpecialtyFa: item.GetTextField("DoctorProfilePart", "SpecialtyFa") ?? item.GetTextField("DoctorProfilePart", "Specialty"),
        SpecialtyEn: item.GetTextField("DoctorProfilePart", "SpecialtyEn"),
        SpecialtyAr: item.GetTextField("DoctorProfilePart", "SpecialtyAr"),
        SpecialtyDe: item.GetTextField("DoctorProfilePart", "SpecialtyDe"),
        BioFa: item.GetTextField("DoctorProfilePart", "BioFa") ?? item.GetTextField("DoctorProfilePart", "Bio"),
        BioEn: item.GetTextField("DoctorProfilePart", "BioEn"),
        BioAr: item.GetTextField("DoctorProfilePart", "BioAr"),
        BioDe: item.GetTextField("DoctorProfilePart", "BioDe"),
        Order: GetIntJson(item, "DoctorProfilePart", "Order"),
        Published: item.Published,
        LegacySourceId: GetStringJson(item, "DoctorProfilePart", "LegacySourceId"),
        Slug: GetStringJson(item, "DoctorProfilePart", "Slug"),
        InstagramUrl: GetStringJson(item, "DoctorProfilePart", "InstagramUrl"),
        IrimcUrl: GetStringJson(item, "DoctorProfilePart", "IrimcUrl"),
        IrimcNo: GetStringJson(item, "DoctorProfilePart", "IrimcNo"),
        IrimcAddress: GetStringJson(item, "DoctorProfilePart", "IrimcAddress"),
        Phone: GetStringJson(item, "DoctorProfilePart", "Phone"));
}
