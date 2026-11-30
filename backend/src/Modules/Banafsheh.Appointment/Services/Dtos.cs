using Banafsheh.Appointment.Models;
using Banafsheh.Shared.Abstractions;

namespace Banafsheh.Appointment.Services;

// ----- DTOs -----

/// <summary>Public representation of an appointment for the REST API.</summary>
public record AppointmentDto(
    string AppointmentId,
    string? PatientUserId,
    string PatientName,
    string PatientPhone,
    string DoctorUserId,
    string ServiceId,
    string ServiceName,
    DateTime StartTimeUtc,
    DateTime EndTimeUtc,
    string Status,
    decimal Price,
    decimal PenaltyAmount,
    decimal RefundAmount,
    DateTime CreatedAtUtc,
    // Convenience fields recomputed in the clinic local time zone (Asia/Tehran).
    string Date,
    int StartMinutes);

// ----- Requests -----

/// <summary>
/// Incoming booking request. <see cref="PatientUserId"/> is ignored in favour of
/// the JWT identity of the caller (null for guests); guests supply name/phone/email.
/// </summary>
public record SubmitAppointmentInput(
    string? PatientUserId,
    string PatientName,
    string PatientPhone,
    string? GuestEmail,
    string DoctorUserId,
    string ServiceId,
    string ServiceName,
    int DurationMinutes,
    decimal Price,
    string Date,
    int StartMinutes,
    string? Note);

/// <summary>Optional body of POST /api/appointments/{id}/cancel.</summary>
public record CancelAppointmentRequest(string? Note);

/// <summary>Body of POST /api/appointments/{id}/status.</summary>
public record ChangeStatusInput(string Status, string? Note);

// ----- Results -----

public record SubmitResult(bool Ok, string? Error, AppointmentDto? Appointment);

public record CancelResult(bool Ok, string? Error, AppointmentDto? Appointment);

/// <summary>Aggregated patient panel dashboard.</summary>
public record PatientDashboardDto(
    IReadOnlyList<AppointmentDto> UpcomingAppointments,
    IReadOnlyList<AppointmentDto> PastAppointments,
    IReadOnlyList<InvoiceDto> UnpaidInvoices,
    int OpenTickets,
    int UnreadNotifications);

/// <summary>
/// Mapping helpers between appointment records and DTOs, plus clinic time zone handling.
/// </summary>
public static class AppointmentMapper
{
    public const string ClinicTimeZoneId = "Asia/Tehran";

    /// <summary>Clinic local time zone with a safe fallback for hosts without tzdata.</summary>
    public static readonly TimeZoneInfo ClinicTimeZone = CreateClinicTimeZone();

    private static TimeZoneInfo CreateClinicTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(ClinicTimeZoneId);
        }
        catch (Exception)
        {
            return TimeZoneInfo.Local;
        }
    }

    /// <summary>
    /// Converts a clinic local date (midnight) plus minutes-from-midnight to UTC.
    /// </summary>
    public static DateTime ToUtc(DateTime dateLocal, int startMinutes)
    {
        var local = dateLocal.Date.AddMinutes(startMinutes);
        return TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), ClinicTimeZone);
    }

    /// <summary>Formats minutes-from-midnight as "HH:mm" (clinic local time).</summary>
    public static string FormatMinutes(int minutes)
        => $"{minutes / 60:D2}:{minutes % 60:D2}";

    public static AppointmentDto ToDto(AppointmentRecord record)
    {
        var local = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(record.StartTime, DateTimeKind.Utc), ClinicTimeZone);

        return new AppointmentDto(
            record.AppointmentId,
            record.PatientUserId,
            record.PatientName,
            record.PatientPhone,
            record.DoctorUserId,
            record.ServiceId,
            record.ServiceName,
            record.StartTime,
            record.EndTime,
            record.Status,
            record.Price,
            record.PenaltyAmount,
            record.RefundAmount,
            record.CreatedAtUtc,
            local.ToString("yyyy-MM-dd"),
            (int)local.TimeOfDay.TotalMinutes);
    }
}
