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
/// Shared sanity bounds for treatment durations accepted by the booking stack.
/// </summary>
public static class BookingLimits
{
    public const int MinSlotDurationMinutes = 5;
    public const int MaxSlotDurationMinutes = 240;
}

/// <summary>
/// Time slot availability and booking operations, implemented by Banafsheh.Clinic
/// and consumed by Banafsheh.Appointment.
/// </summary>
public interface ITimeSlotService
{
    /// <summary>
    /// Returns the candidate slots for a doctor on a date, computed from the doctor's
    /// working hours, for a treatment of the given duration (minutes). Availability
    /// accounts for booked slot documents AND (when an
    /// <see cref="IAppointmentOccupancyProvider"/> is registered) active appointments.
    /// </summary>
    Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(
        string doctorUserId, DateTime dateLocal, int durationMinutes);

    /// <summary>
    /// Atomically books a slot for an appointment: under a per (doctor, date) lock the
    /// working hours, overlap (slots + active appointments) and past-time constraints
    /// are validated, the slot document is saved and flushed. Returns false when the
    /// slot must not be booked. Use <see cref="PrepareSlotReleaseAsync"/> plus a shared
    /// session flush when the appointment itself must be persisted atomically.
    /// </summary>
    Task<bool> TryBookSlotAsync(
        string doctorUserId, DateTime dateLocal, int startMinutes, int endMinutes, string appointmentId);

    /// <summary>
    /// Marks the slot bound to an appointment for deletion in the CURRENT session
    /// without flushing, so callers can commit appointment update + slot release in a
    /// single atomic SaveChangesAsync. Returns true when a slot was found and marked.
    /// </summary>
    Task<bool> PrepareSlotReleaseAsync(string appointmentId);

    /// <summary>Frees the slot bound to an appointment (cancellation, own flush).</summary>
    Task ReleaseSlotAsync(string appointmentId);
}

/// <summary>
/// Exposes the time ranges already taken by appointments for a doctor on a clinic
/// local date (yyyy-MM-dd). Implemented by Banafsheh.Appointment (active statuses
/// only) and consumed by Banafsheh.Clinic's slot engine, so availability and
/// double-booking prevention see BOTH slot documents and appointment records.
/// </summary>
public interface IAppointmentOccupancyProvider
{
    Task<IReadOnlyList<(int StartMinutes, int EndMinutes)>> GetActiveIntervalsAsync(
        string doctorUserId, string dateKey);
}

/// <summary>
/// Read-only server-side snapshot of a clinic service, used by booking code to
/// derive trusted name/duration/price instead of trusting client input.
/// </summary>
public record ServiceSnapshot(
    string ContentItemId,
    string Title,
    int? DurationMinutes,
    decimal? Price);

/// <summary>
/// Server-side directory of bookable clinic entities. Implemented by
/// Banafsheh.Clinic and consumed by Banafsheh.Appointment so that booking
/// validation is performed against real published content, never client input.
/// </summary>
public interface IClinicDirectory
{
    /// <summary>Returns the published service, or null when it does not exist.</summary>
    Task<ServiceSnapshot?> FindServiceAsync(string contentItemId);

    /// <summary>True when the doctorUserId belongs to an existing Orchard user account.</summary>
    Task<bool> DoctorExistsAsync(string doctorUserId);
}
