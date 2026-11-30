namespace Banafsheh.Clinic.Models;

/// <summary>Weekly working window of a doctor. Times are minutes from midnight, clinic local time.</summary>
public class DoctorWorkingHourRecord
{
    public long Id { get; set; }

    public string DoctorUserId { get; set; } = string.Empty;

    /// <summary>0 = Sunday ... 6 = Saturday (matches DayOfWeek).</summary>
    public int DayOfWeek { get; set; }

    public int StartMinutes { get; set; }

    public int EndMinutes { get; set; }

    public bool IsEnabled { get; set; } = true;

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>A bookable slot bound to an appointment. Stored as a YesSql document.</summary>
public class TimeSlotRecord
{
    public long Id { get; set; }

    public string DoctorUserId { get; set; } = string.Empty;

    /// <summary>Local date in yyyy-MM-dd form.</summary>
    public string Date { get; set; } = string.Empty;

    public int StartMinutes { get; set; }

    public int EndMinutes { get; set; }

    public bool IsBooked { get; set; }

    public string? AppointmentId { get; set; }

    public DateTime CreatedAtUtc { get; set; }
}
