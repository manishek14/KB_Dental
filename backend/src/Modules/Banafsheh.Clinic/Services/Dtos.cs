namespace Banafsheh.Clinic.Services;

/// <summary>
/// Clinic DTOs (audit §3).
///
/// The trilingual display fields (…Fa/…En/…Ar) and Order/Published live on the
/// Orchard content items as plain JSON keys inside the ServicePart /
/// DoctorProfilePart object — no Orchard content-definition changes are
/// required, and legacy items seeded before this field set keep working:
/// the …Fa values fall back to DisplayText / the single-language fields when
/// the JSON keys are absent (see ClinicService.MapService / MapDoctor).
/// </summary>
public record ServiceDto(
    string ContentItemId,
    string Title,
    int? DurationMinutes,
    decimal? Price,
    string? ShortDescription,
    string? Icon,
    string? TitleFa,
    string? TitleEn,
    string? TitleAr,
    string? DescFa,
    string? DescEn,
    string? DescAr,
    int? Order,
    bool Published,
    string? LegacySourceId = null);

public record DoctorDto(
    string ContentItemId,
    string? DoctorUserId,
    string FullName,
    string? Specialty,
    string? SubSpecialty,
    string? Bio,
    int? ExperienceYears,
    decimal? PricePerVisit,
    string? PhotoUrl,
    string? NameFa,
    string? NameEn,
    string? NameAr,
    string? SpecialtyFa,
    string? SpecialtyEn,
    string? SpecialtyAr,
    string? BioFa,
    string? BioEn,
    string? BioAr,
    int? Order,
    bool Published,
    string? LegacySourceId = null);

public record WorkingHourDto(int DayOfWeek, int StartMinutes, int EndMinutes, bool IsEnabled = true);

public record ServiceInput(
    string Title,
    int DurationMinutes,
    decimal Price,
    string? ShortDescription,
    string? Icon,
    string? TitleEn,
    string? TitleAr,
    string? ShortDescriptionEn,
    string? ShortDescriptionAr,
    int Order,
    bool Published,
    string? LegacySourceId = null)
{
    /// <summary>Compact constructor: legacy clients may omit the newer fields.</summary>
    public ServiceInput(
        string Title, int DurationMinutes, decimal Price,
        string? ShortDescription = null, string? Icon = null)
        : this(Title, DurationMinutes, Price, ShortDescription, Icon,
               TitleEn: null, TitleAr: null, ShortDescriptionEn: null,
               ShortDescriptionAr: null, Order: 0, Published: true)
    {
    }
}

public record DoctorInput(
    string FullName,
    string? LinkedUserId,
    string? Specialty,
    string? SubSpecialty,
    string? Bio,
    int? ExperienceYears,
    decimal? PricePerVisit,
    string? PhotoUrl,
    string? FullNameEn,
    string? FullNameAr,
    string? SpecialtyEn,
    string? SpecialtyAr,
    string? BioEn,
    string? BioAr,
    int Order,
    bool Published,
    string? LegacySourceId = null)
{
    /// <summary>Compact constructor: legacy clients may omit the newer fields.</summary>
    public DoctorInput(
        string FullName, string? LinkedUserId = null, string? Specialty = null,
        string? SubSpecialty = null, string? Bio = null,
        int? ExperienceYears = null, decimal? PricePerVisit = null,
        string? PhotoUrl = null)
        : this(FullName, LinkedUserId, Specialty, SubSpecialty, Bio,
               ExperienceYears, PricePerVisit, PhotoUrl,
               FullNameEn: null, FullNameAr: null,
               SpecialtyEn: null, SpecialtyAr: null,
               BioEn: null, BioAr: null,
               Order: 0, Published: true)
    {
    }
}

public record WorkingHoursInput(IReadOnlyList<WorkingHourDto> Hours);
