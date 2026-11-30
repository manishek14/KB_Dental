namespace Banafsheh.Shared.Abstractions;

/// <summary>
/// A bookable time slot for a doctor on a specific local date.
/// Times are expressed in minutes from midnight, in the clinic local time zone.
/// </summary>
public record TimeSlotDto(
    string Date,
    int StartMinutes,
    int EndMinutes,
    bool Available);

/// <summary>
/// Time slot availability and booking operations, implemented by Banafsheh.Clinic
/// and consumed by Banafsheh.Appointment.
/// </summary>
public interface ITimeSlotService
{
    /// <summary>
    /// Returns the candidate slots for a doctor on a date, computed from the doctor's
    /// working hours, for a treatment of the given duration (minutes).
    /// </summary>
    Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(
        string doctorUserId, DateTime dateLocal, int durationMinutes);

    /// <summary>
    /// Atomically books a slot for an appointment. Returns false when the slot is
    /// already booked or outside the doctor's working hours.
    /// </summary>
    Task<bool> TryBookSlotAsync(
        string doctorUserId, DateTime dateLocal, int startMinutes, int endMinutes, string appointmentId);

    /// <summary>Frees the slot bound to an appointment (cancellation).</summary>
    Task ReleaseSlotAsync(string appointmentId);
}
