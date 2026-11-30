using Banafsheh.Shared;

namespace Banafsheh.Appointment.Models;

/// <summary>
/// A booked / requested appointment (YesSql document).
/// </summary>
public class AppointmentRecord
{
    public long Id { get; set; }

    /// <summary>Business id (GUID "N") used in URLs and cross-module references.</summary>
    public string AppointmentId { get; set; } = string.Empty;

    /// <summary>Orchard user id of the patient; null for guest bookings.</summary>
    public string? PatientUserId { get; set; }

    public string PatientName { get; set; } = string.Empty;

    public string PatientPhone { get; set; } = string.Empty;

    /// <summary>Orchard user id of the doctor.</summary>
    public string DoctorUserId { get; set; } = string.Empty;

    /// <summary>Content item id of the booked service.</summary>
    public string ServiceId { get; set; } = string.Empty;

    public string ServiceName { get; set; } = string.Empty;

    /// <summary>Start time in UTC (converted from the clinic local date + minutes).</summary>
    public DateTime StartTime { get; set; }

    /// <summary>End time in UTC.</summary>
    public DateTime EndTime { get; set; }

    /// <summary>One of <see cref="ClinicConstants.AppointmentStatuses"/>.</summary>
    public string Status { get; set; } = ClinicConstants.AppointmentStatuses.Pending;

    public decimal Price { get; set; }

    public decimal PenaltyAmount { get; set; }

    public decimal RefundAmount { get; set; }

    public DateTime? CancelledAtUtc { get; set; }

    public string? CancellationReason { get; set; }

    /// <summary>"Guest", "Patient" or "Admin".</summary>
    public string Source { get; set; } = "Guest";

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>
/// The raw incoming booking request (keeps guest data and the free-text note).
/// </summary>
public class AppointmentRequestRecord
{
    public long Id { get; set; }

    /// <summary>Business id (GUID "N") of the request.</summary>
    public string RequestId { get; set; } = string.Empty;

    /// <summary>Business id of the appointment created from this request.</summary>
    public string? AppointmentId { get; set; }

    /// <summary>Orchard user id; null for guest requests.</summary>
    public string? PatientUserId { get; set; }

    public string GuestName { get; set; } = string.Empty;

    public string GuestPhone { get; set; } = string.Empty;

    public string? GuestEmail { get; set; }

    public string ServiceId { get; set; } = string.Empty;

    public string DoctorUserId { get; set; } = string.Empty;

    /// <summary>Clinic local date, "yyyy-MM-dd".</summary>
    public string Date { get; set; } = string.Empty;

    /// <summary>Minutes from midnight, clinic local time.</summary>
    public int StartMinutes { get; set; }

    public string? Note { get; set; }

    /// <summary>"Guest", "Patient" or "Admin".</summary>
    public string Source { get; set; } = "Guest";

    public DateTime CreatedAtUtc { get; set; }
}

/// <summary>
/// One status transition of an appointment (audit trail).
/// </summary>
public class AppointmentStatusHistoryRecord
{
    public long Id { get; set; }

    /// <summary>Business id of the appointment.</summary>
    public string AppointmentId { get; set; } = string.Empty;

    /// <summary>Status before the transition; null for the initial state.</summary>
    public string? FromStatus { get; set; }

    public string ToStatus { get; set; } = string.Empty;

    /// <summary>Orchard user id of who performed the change; null for system/guest actions.</summary>
    public string? ChangedByUserId { get; set; }

    public string? Note { get; set; }

    public DateTime CreatedAtUtc { get; set; }
}
