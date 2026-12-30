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
    // Owner round (2026-12-30) — German joins the trilingual block. Plain
    // JSON keys like the rest: legacy items without them map to null and the
    // frontend falls back En → Fa.
    string? TitleDe,
    string? DescFa,
    string? DescEn,
    string? DescAr,
    string? DescDe,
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
    // Owner round (2026-12-30) — German joins the trilingual block.
    string? NameDe,
    string? SpecialtyFa,
    string? SpecialtyEn,
    string? SpecialtyAr,
    string? SpecialtyDe,
    string? BioFa,
    string? BioEn,
    string? BioAr,
    string? BioDe,
    int? Order,
    bool Published,
    string? LegacySourceId = null,
    // Owner round §2B — public doctor-detail page metadata. Plain-JSON keys
    // like the trilingual block (no content-definition change needed).
    string? Slug = null,
    string? InstagramUrl = null,
    string? IrimcUrl = null,
    string? IrimcNo = null,
    string? IrimcAddress = null,
    string? Phone = null);

public record WorkingHourDto(int DayOfWeek, int StartMinutes, int EndMinutes, bool IsEnabled = true);

public record ServiceInput(
    string Title,
    int DurationMinutes,
    decimal Price,
    string? ShortDescription,
    string? Icon,
    string? TitleEn,
    string? TitleAr,
    string? TitleDe,
    string? ShortDescriptionEn,
    string? ShortDescriptionAr,
    string? ShortDescriptionDe,
    int Order,
    bool Published,
    string? LegacySourceId = null)
{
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
    string? FullNameDe,
    string? SpecialtyEn,
    string? SpecialtyAr,
    string? SpecialtyDe,
    string? BioEn,
    string? BioAr,
    string? BioDe,
    int Order,
    bool Published,
    string? LegacySourceId = null,
    // Owner round §2B — nullable so admin edits that omit them PRESERVE the
    // seeded values (UpdateDoctorAsync coalesces nulls with the stored JSON).
    string? Slug = null,
    string? InstagramUrl = null,
    string? IrimcUrl = null,
    string? IrimcNo = null,
    string? IrimcAddress = null,
    string? Phone = null)
{
}

public record WorkingHoursInput(IReadOnlyList<WorkingHourDto> Hours);
