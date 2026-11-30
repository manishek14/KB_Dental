using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Content;
using System.Text.Json.Nodes;
using OrchardCore.ContentManagement;
using OrchardCore.ContentManagement.Records;
using YesSql;

namespace Banafsheh.Clinic.Services;

/// <summary>CRUD + queries for clinic services, doctors and working hours.</summary>
public interface IClinicService
{
    Task<IReadOnlyList<ServiceDto>> GetServicesAsync();

    Task<ServiceDto?> GetServiceAsync(string contentItemId);

    Task<ServiceDto> CreateServiceAsync(ServiceInput input);

    Task<ServiceDto?> UpdateServiceAsync(string contentItemId, ServiceInput input);

    Task<bool> DeleteServiceAsync(string contentItemId);

    Task<IReadOnlyList<DoctorDto>> GetDoctorsAsync();

    Task<DoctorDto?> GetDoctorAsync(string contentItemId);

    Task<DoctorDto> CreateDoctorAsync(DoctorInput input);

    Task<DoctorDto?> UpdateDoctorAsync(string contentItemId, DoctorInput input);

    Task<bool> DeleteDoctorAsync(string contentItemId);

    Task<IReadOnlyList<WorkingHourDto>> GetWorkingHoursAsync(string doctorUserId);

    Task<IReadOnlyList<WorkingHourDto>> UpsertWorkingHoursAsync(string doctorUserId, IReadOnlyList<WorkingHourDto> hours);
}

public class ClinicService : IClinicService
{
    private readonly ISession _session;
    private readonly IContentManager _contentManager;

    public ClinicService(ISession session, IContentManager contentManager)
    {
        _session = session;
        _contentManager = contentManager;
    }

    // ----- Services -----

    public async Task<IReadOnlyList<ServiceDto>> GetServicesAsync()
    {
        var items = await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == ClinicConstants.ContentTypes.Service && x.Published && x.Latest)
            .OrderByDescending(x => x.CreatedUtc)
            .ListAsync();

        return items.Select(MapService).ToList();
    }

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
        item.Content["ServicePart"] = new JsonObject
        {
            ["DurationMinutes"] = new JsonObject { ["Value"] = input.DurationMinutes },
            ["Price"] = new JsonObject { ["Value"] = input.Price },
            ["ShortDescription"] = new JsonObject { ["Text"] = input.ShortDescription ?? string.Empty },
            ["Icon"] = new JsonObject { ["Text"] = input.Icon ?? string.Empty },
        };

        await _contentManager.CreateAsync(item, VersionOptions.Published);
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
        item.Content["ServicePart"] = new JsonObject
        {
            ["DurationMinutes"] = new JsonObject { ["Value"] = input.DurationMinutes },
            ["Price"] = new JsonObject { ["Value"] = input.Price },
            ["ShortDescription"] = new JsonObject { ["Text"] = input.ShortDescription ?? string.Empty },
            ["Icon"] = new JsonObject { ["Text"] = input.Icon ?? string.Empty },
        };

        await _contentManager.PublishAsync(item);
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

        return items.Select(MapDoctor).ToList();
    }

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

        await _contentManager.CreateAsync(item, VersionOptions.Published);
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

        item.DisplayText = input.FullName;
        item.Content["DoctorProfilePart"] = BuildDoctorPart(input);

        await _contentManager.PublishAsync(item);
        await _session.SaveChangesAsync();

        return MapDoctor(item);
    }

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

    private async Task<ContentItem?> GetContentItemAsync(string contentType, string contentItemId) =>
        await _session.Query<ContentItem, ContentItemIndex>(x =>
                x.ContentType == contentType &&
                x.ContentItemId == contentItemId && x.Latest)
            .FirstOrDefaultAsync();

    private static JsonObject BuildDoctorPart(DoctorInput input)
    {
        var part = new JsonObject
        {
            ["Specialty"] = new JsonObject { ["Text"] = input.Specialty ?? string.Empty },
            ["SubSpecialty"] = new JsonObject { ["Text"] = input.SubSpecialty ?? string.Empty },
            ["Bio"] = new JsonObject { ["Text"] = input.Bio ?? string.Empty },
            ["PhotoUrl"] = new JsonObject { ["Text"] = input.PhotoUrl ?? string.Empty },
        };

        if (input.ExperienceYears is not null)
        {
            part["ExperienceYears"] = new JsonObject { ["Value"] = input.ExperienceYears.Value };
        }

        if (input.PricePerVisit is not null)
        {
            part["PricePerVisit"] = new JsonObject { ["Value"] = input.PricePerVisit.Value };
        }

        if (!string.IsNullOrWhiteSpace(input.LinkedUserId))
        {
            part["LinkedUser"] = new JsonObject
            {
                ["UserIds"] = new JsonArray(input.LinkedUserId),
            };
        }

        return part;
    }

    private static ServiceDto MapService(ContentItem item) => new(
        ContentItemId: item.ContentItemId,
        Title: item.DisplayText ?? string.Empty,
        DurationMinutes: item.GetIntField("ServicePart", "DurationMinutes"),
        Price: item.GetNumericField("ServicePart", "Price"),
        ShortDescription: item.GetTextField("ServicePart", "ShortDescription"),
        Icon: item.GetTextField("ServicePart", "Icon"));

    private static DoctorDto MapDoctor(ContentItem item) => new(
        ContentItemId: item.ContentItemId,
        DoctorUserId: item.GetUserIds("DoctorProfilePart", "LinkedUser").FirstOrDefault(),
        FullName: item.DisplayText ?? string.Empty,
        Specialty: item.GetTextField("DoctorProfilePart", "Specialty"),
        SubSpecialty: item.GetTextField("DoctorProfilePart", "SubSpecialty"),
        Bio: item.GetTextField("DoctorProfilePart", "Bio"),
        ExperienceYears: item.GetIntField("DoctorProfilePart", "ExperienceYears"),
        PricePerVisit: item.GetNumericField("DoctorProfilePart", "PricePerVisit"),
        PhotoUrl: item.GetTextField("DoctorProfilePart", "PhotoUrl"));
}
