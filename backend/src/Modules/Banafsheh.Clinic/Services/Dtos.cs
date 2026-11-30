namespace Banafsheh.Clinic.Services;

public record ServiceDto(
    string ContentItemId,
    string Title,
    int? DurationMinutes,
    decimal? Price,
    string? ShortDescription,
    string? Icon);

public record DoctorDto(
    string ContentItemId,
    string? DoctorUserId,
    string FullName,
    string? Specialty,
    string? SubSpecialty,
    string? Bio,
    int? ExperienceYears,
    decimal? PricePerVisit,
    string? PhotoUrl);

public record WorkingHourDto(int DayOfWeek, int StartMinutes, int EndMinutes, bool IsEnabled = true);

public record ServiceInput(string Title, int DurationMinutes, decimal Price, string? ShortDescription, string? Icon);

public record DoctorInput(
    string FullName,
    string? LinkedUserId,
    string? Specialty,
    string? SubSpecialty,
    string? Bio,
    int? ExperienceYears,
    decimal? PricePerVisit,
    string? PhotoUrl);

public record WorkingHoursInput(IReadOnlyList<WorkingHourDto> Hours);
