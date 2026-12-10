using Banafsheh.Appointment.Indexes;
using Banafsheh.Appointment.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Microsoft.Extensions.Logging;
using System.Globalization;
using YesSql;

namespace Banafsheh.Appointment.Services;

/// <summary>
/// Appointment booking, listing, status management and the cancellation policy
/// (no cancellation within 60 minutes of the start time, 15% penalty within 24 hours).
///
/// Trust model: the service name, duration and price are ALWAYS resolved server-side
/// from the published clinic content (IClinicDirectory); values submitted by the
/// client are ignored. The doctor must exist and the requested start must be in the
/// future. Slot booking, appointment persistence and cancellation are kept
/// consistent atomically (single session flush) with compensation for the
/// slot-first booking order.
/// </summary>
public interface IAppointmentService
{
    Task<SubmitResult> SubmitAsync(SubmitAppointmentInput input, string? currentUserId);

    Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(string doctorUserId, DateTime dateLocal, int durationMinutes);

    Task<(IReadOnlyList<AppointmentDto> Items, int Total)> GetMyAppointmentsAsync(string userId, int page, int pageSize);

    Task<AppointmentDto?> GetAsync(string appointmentId);

    Task<CancelResult> CancelAsync(string appointmentId, string? currentUserId, bool isStaff, string? note);

    Task<(IReadOnlyList<AppointmentDto> Items, int Total)> GetAllAsync(
        string? status, string? doctorUserId, DateTime? dateFromUtc, DateTime? dateToUtc, int page, int pageSize);

    Task<bool> ChangeStatusAsync(string appointmentId, string newStatus, string? changedByUserId, string? note);
}

public class AppointmentService : IAppointmentService
{
    public const string SourceGuest = "Guest";
    public const string SourcePatient = "Patient";
    public const string SourceAdmin = "Admin";

    private const int MaxPageSize = 100;

    private readonly ISession _session;
    private readonly ITimeSlotService _timeSlotService;
    private readonly IPaymentService _paymentService;
    private readonly INotificationService _notificationService;
    private readonly IClinicDirectory _clinicDirectory;
    private readonly ILogger<AppointmentService> _logger;

    public AppointmentService(
        ISession session,
        ITimeSlotService timeSlotService,
        IPaymentService paymentService,
        INotificationService notificationService,
        IClinicDirectory clinicDirectory,
        ILogger<AppointmentService> logger)
    {
        _session = session;
        _timeSlotService = timeSlotService;
        _paymentService = paymentService;
        _notificationService = notificationService;
        _clinicDirectory = clinicDirectory;
        _logger = logger;
    }

    // ----- Submission -----

    public async Task<SubmitResult> SubmitAsync(SubmitAppointmentInput input, string? currentUserId)
    {
        if (string.IsNullOrWhiteSpace(input.ServiceId))
        {
            return new SubmitResult(false, "service_required", null);
        }

        if (string.IsNullOrWhiteSpace(input.DoctorUserId))
        {
            return new SubmitResult(false, "doctor_required", null);
        }

        if (string.IsNullOrWhiteSpace(input.PatientName))
        {
            return new SubmitResult(false, "patient_name_required", null);
        }

        if (string.IsNullOrWhiteSpace(input.PatientPhone))
        {
            return new SubmitResult(false, "patient_phone_required", null);
        }

        if (input.StartMinutes < 0 || input.StartMinutes >= 24 * 60)
        {
            return new SubmitResult(false, "invalid_start_minutes", null);
        }

        if (!DateTime.TryParseExact(input.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var dateLocal))
        {
            return new SubmitResult(false, "invalid_date", null);
        }

        // ----- Server-side trust boundary -----
        // The service must exist, be published and bookable; its name, duration and
        // price come from the trusted content, never from the client payload.
        var service = await _clinicDirectory.FindServiceAsync(input.ServiceId);
        if (service is null)
        {
            return new SubmitResult(false, "service_not_found", null);
        }

        var durationMinutes = service.DurationMinutes!.Value;
        var price = service.Price!.Value;

        // The doctor must be a real, published clinic doctor linked to a user account.
        if (!await _clinicDirectory.DoctorExistsAsync(input.DoctorUserId))
        {
            return new SubmitResult(false, "doctor_not_found", null);
        }

        // The requested start must be in the future (small clock-skew tolerance).
        var startTimeUtc = AppointmentMapper.ToUtc(dateLocal, input.StartMinutes);
        if (startTimeUtc <= DateTime.UtcNow.AddMinutes(-1))
        {
            return new SubmitResult(false, "slot_in_past", null);
        }

        var appointmentId = Guid.NewGuid().ToString("N");
        var endTimeUtc = startTimeUtc.AddMinutes(durationMinutes);
        var now = DateTime.UtcNow;

        // Atomically book the slot; the caller maps "slot_unavailable" to 409.
        var booked = await _timeSlotService.TryBookSlotAsync(
            input.DoctorUserId, dateLocal, input.StartMinutes, input.StartMinutes + durationMinutes, appointmentId);
        if (!booked)
        {
            return new SubmitResult(false, "slot_unavailable", null);
        }

        var source = currentUserId is null ? SourceGuest : SourcePatient;
        var status = ClinicConstants.AppointmentStatuses.Pending;

        var appointment = new AppointmentRecord
        {
            AppointmentId = appointmentId,
            PatientUserId = currentUserId,
            PatientName = input.PatientName.Trim(),
            PatientPhone = input.PatientPhone.Trim(),
            DoctorUserId = input.DoctorUserId,
            ServiceId = service.ContentItemId,
            ServiceName = service.Title,
            StartTime = startTimeUtc,
            EndTime = endTimeUtc,
            Status = status,
            Price = price,
            Source = source,
            CreatedAtUtc = now,
        };

        var request = new AppointmentRequestRecord
        {
            RequestId = Guid.NewGuid().ToString("N"),
            AppointmentId = appointmentId,
            PatientUserId = currentUserId,
            GuestName = input.PatientName.Trim(),
            GuestPhone = input.PatientPhone.Trim(),
            GuestEmail = string.IsNullOrWhiteSpace(input.GuestEmail) ? null : input.GuestEmail.Trim(),
            ServiceId = service.ContentItemId,
            DoctorUserId = input.DoctorUserId,
            Date = input.Date,
            StartMinutes = input.StartMinutes,
            Note = string.IsNullOrWhiteSpace(input.Note) ? null : input.Note.Trim(),
            Source = source,
            CreatedAtUtc = now,
        };

        try
        {
            await _session.SaveAsync(appointment);
            await _session.SaveAsync(request);
            await _session.SaveAsync(NewHistory(appointmentId, null, status, currentUserId, input.Note, now));
            await _session.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            // Compensation: the slot was already committed; release it so no orphaned
            // occupied slot can outlive a failed appointment registration.
            _logger.LogError(ex, "Failed to persist appointment {AppointmentId}; releasing its slot", appointmentId);
            try
            {
                await _timeSlotService.ReleaseSlotAsync(appointmentId);
            }
            catch (Exception releaseEx)
            {
                _logger.LogError(releaseEx,
                    "CRITICAL: failed to release slot of failed appointment {AppointmentId}; manual cleanup required",
                    appointmentId);
            }

            return new SubmitResult(false, "booking_failed", null);
        }

        // Notify the patient (only when logged in); never fail the booking on a notification error.
        if (currentUserId is not null)
        {
            try
            {
                await _notificationService.NotifyUserAsync(
                    currentUserId,
                    NotificationType.Appointment,
                    "Appointment request received",
                    $"Your request for {appointment.ServiceName} on {input.Date} at {AppointmentMapper.FormatMinutes(input.StartMinutes)} is pending confirmation.");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to notify patient {UserId} about appointment {AppointmentId}",
                    currentUserId, appointmentId);
            }
        }

        // Ensure the invoice exists; an invoice failure must never block the booking,
        // but it must be traceable — a history note is written for staff visibility.
        try
        {
            await _paymentService.EnsureAppointmentInvoiceAsync(
                appointmentId, currentUserId, appointment.PatientName, appointment.PatientPhone,
                price, $"Appointment {appointment.ServiceName} {input.Date} {input.StartMinutes}");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to ensure invoice for appointment {AppointmentId}", appointmentId);
            await _session.SaveAsync(NewHistory(
                appointmentId, status, status, currentUserId,
                "invoice_creation_failed", DateTime.UtcNow));
            await _session.SaveChangesAsync();
        }

        return new SubmitResult(true, null, AppointmentMapper.ToDto(appointment));
    }

    // ----- Availability -----

    public async Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(
        string doctorUserId, DateTime dateLocal, int durationMinutes)
        => await _timeSlotService.GetAvailableSlotsAsync(doctorUserId, dateLocal.Date, durationMinutes);

    // ----- Queries -----

    public async Task<(IReadOnlyList<AppointmentDto> Items, int Total)> GetMyAppointmentsAsync(
        string userId, int page, int pageSize)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var total = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.PatientUserId == userId)
            .CountAsync();

        var records = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.PatientUserId == userId)
            .OrderByDescending(x => x.StartTime)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .ListAsync();

        return (records.Select(AppointmentMapper.ToDto).ToList(), total);
    }

    public async Task<AppointmentDto?> GetAsync(string appointmentId)
    {
        var record = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        return record is null ? null : AppointmentMapper.ToDto(record);
    }

    public async Task<(IReadOnlyList<AppointmentDto> Items, int Total)> GetAllAsync(
        string? status, string? doctorUserId, DateTime? dateFromUtc, DateTime? dateToUtc, int page, int pageSize)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var total = await BuildAdminQuery(status, doctorUserId, dateFromUtc, dateToUtc).CountAsync();

        var records = await BuildAdminQuery(status, doctorUserId, dateFromUtc, dateToUtc)
            .OrderByDescending(x => x.StartTime)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .ListAsync();

        return (records.Select(AppointmentMapper.ToDto).ToList(), total);
    }

    // ----- Cancellation -----

    public async Task<CancelResult> CancelAsync(string appointmentId, string? currentUserId, bool isStaff, string? note)
    {
        var record = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        if (record is null)
        {
            return new CancelResult(false, "not_found", null);
        }

        if (!isStaff && (currentUserId is null || record.PatientUserId != currentUserId))
        {
            return new CancelResult(false, "forbidden", null);
        }

        if (record.Status is ClinicConstants.AppointmentStatuses.Completed
            or ClinicConstants.AppointmentStatuses.CancelledByPatient
            or ClinicConstants.AppointmentStatuses.CancelledByClinic
            or ClinicConstants.AppointmentStatuses.NoShow)
        {
            return new CancelResult(false, "invalid_status", null);
        }

        var minutesUntilStart = (record.StartTime - DateTime.UtcNow).TotalMinutes;

        // THE cancellation policy (pure evaluator in Banafsheh.Shared — unit
        // tested at the 59/60/1439/1440/1441-minute boundaries):
        //   < 60 min           -> patient cancellation forbidden;
        //   60 min .. 24 h     -> allowed with the 15% penalty;
        //   > 24 h             -> allowed without penalty;
        //   clinic-side cancel -> always allowed without penalty.
        // (Before this fix PenaltyWindowHours existed but was never applied,
        // so even cancellations days ahead carried the 15% penalty.)
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff, minutesUntilStart);
        if (!decision.Allowed)
        {
            return new CancelResult(false, decision.DenyReason, null);
        }

        var penalty = record.Price > 0
            ? Math.Round(record.Price * decision.PenaltyPercent / 100m, 2)
            : 0m;
        var refund = record.Price - penalty;
        var newStatus = isStaff
            ? ClinicConstants.AppointmentStatuses.CancelledByClinic
            : ClinicConstants.AppointmentStatuses.CancelledByPatient;
        var now = DateTime.UtcNow;

        var oldStatus = record.Status;
        record.Status = newStatus;
        record.PenaltyAmount = penalty;
        record.RefundAmount = refund;
        record.CancelledAtUtc = now;
        record.CancellationReason = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        record.UpdatedAtUtc = now;

        // Atomic: appointment update + status history + slot release in ONE flush, so
        // a cancelled appointment can never keep its slot occupied (or vice versa).
        var slotMarked = await _timeSlotService.PrepareSlotReleaseAsync(appointmentId);
        await _session.SaveAsync(record);
        await _session.SaveAsync(NewHistory(appointmentId, oldStatus, newStatus, currentUserId, note, now));
        await _session.SaveChangesAsync();

        if (!slotMarked)
        {
            // No slot document existed for this appointment (e.g. seeded/legacy data);
            // the occupancy provider now excludes it because the status is terminal.
            _logger.LogInformation(
                "No slot document to release for cancelled appointment {AppointmentId}", appointmentId);
        }

        try
        {
            await _paymentService.ApplyCancellationAsync(appointmentId, penalty, refund);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to apply cancellation to the invoice of appointment {AppointmentId}", appointmentId);
            await _session.SaveAsync(NewHistory(
                appointmentId, newStatus, newStatus, currentUserId,
                "invoice_cancellation_failed", DateTime.UtcNow));
            await _session.SaveChangesAsync();
        }

        var dto = AppointmentMapper.ToDto(record);
        if (record.PatientUserId is not null)
        {
            try
            {
                await _notificationService.NotifyUserAsync(
                    record.PatientUserId,
                    NotificationType.Appointment,
                    "Appointment cancelled",
                    $"Your appointment for {record.ServiceName} on {dto.Date} at {AppointmentMapper.FormatMinutes(dto.StartMinutes)} was cancelled." +
                    (penalty > 0
                        ? $" A penalty of {penalty:0.##} was applied; refundable amount is {refund:0.##}."
                        : " The full amount is refundable."));
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to notify patient about cancellation of appointment {AppointmentId}", appointmentId);
            }
        }

        return new CancelResult(true, null, dto);
    }

    // ----- Status management (staff) -----

    public async Task<bool> ChangeStatusAsync(string appointmentId, string newStatus, string? changedByUserId, string? note)
    {
        if (string.IsNullOrWhiteSpace(newStatus) ||
            Array.IndexOf(ClinicConstants.AppointmentStatuses.All, newStatus) < 0)
        {
            return false;
        }

        var record = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        if (record is null)
        {
            return false;
        }

        if (record.Status == newStatus)
        {
            return true; // idempotent no-op
        }

        var oldStatus = record.Status;
        var now = DateTime.UtcNow;

        record.Status = newStatus;
        record.UpdatedAtUtc = now;

        var isCancellation = newStatus == ClinicConstants.AppointmentStatuses.CancelledByClinic ||
                             newStatus == ClinicConstants.AppointmentStatuses.CancelledByPatient;

        if (isCancellation)
        {
            // Status changes are staff-only, so this is a clinic-side cancellation:
            // no penalty, the full amount is refundable.
            record.PenaltyAmount = 0m;
            record.RefundAmount = record.Price;
            record.CancelledAtUtc = now;
            record.CancellationReason = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        }

        // Atomic: status change + history + (on cancellation) slot release in ONE flush.
        if (isCancellation)
        {
            await _timeSlotService.PrepareSlotReleaseAsync(appointmentId);
        }

        await _session.SaveAsync(record);
        await _session.SaveAsync(NewHistory(appointmentId, oldStatus, newStatus, changedByUserId, note, now));
        await _session.SaveChangesAsync();

        var dto = AppointmentMapper.ToDto(record);

        if (isCancellation)
        {
            try
            {
                await _paymentService.ApplyCancellationAsync(appointmentId, record.PenaltyAmount, record.RefundAmount);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to apply cancellation to the invoice of appointment {AppointmentId}", appointmentId);
                await _session.SaveAsync(NewHistory(
                    appointmentId, newStatus, newStatus, changedByUserId,
                    "invoice_cancellation_failed", DateTime.UtcNow));
                await _session.SaveChangesAsync();
            }

            if (record.PatientUserId is not null)
            {
                try
                {
                    await _notificationService.NotifyUserAsync(
                        record.PatientUserId,
                        NotificationType.Appointment,
                        "Appointment cancelled",
                        $"Your appointment for {record.ServiceName} on {dto.Date} at {AppointmentMapper.FormatMinutes(dto.StartMinutes)} was cancelled by the clinic.");
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to notify patient about cancellation of appointment {AppointmentId}", appointmentId);
                }
            }
        }
        else if (newStatus == ClinicConstants.AppointmentStatuses.Confirmed && record.PatientUserId is not null)
        {
            try
            {
                await _notificationService.NotifyUserAsync(
                    record.PatientUserId,
                    NotificationType.Appointment,
                    "Appointment confirmed",
                    $"Your appointment for {record.ServiceName} on {dto.Date} at {AppointmentMapper.FormatMinutes(dto.StartMinutes)} has been confirmed.");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to notify patient about confirmation of appointment {AppointmentId}", appointmentId);
            }
        }

        return true;
    }

    // ----- helpers -----

    private IQuery<AppointmentRecord, AppointmentIndex> BuildAdminQuery(
        string? status, string? doctorUserId, DateTime? dateFromUtc, DateTime? dateToUtc)
    {
        var query = _session.Query<AppointmentRecord, AppointmentIndex>();

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(x => x.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(doctorUserId))
        {
            query = query.Where(x => x.DoctorUserId == doctorUserId);
        }

        if (dateFromUtc.HasValue)
        {
            var from = dateFromUtc.Value;
            query = query.Where(x => x.StartTime >= from);
        }

        if (dateToUtc.HasValue)
        {
            var to = dateToUtc.Value;
            query = query.Where(x => x.StartTime <= to);
        }

        return query;
    }

    private static AppointmentStatusHistoryRecord NewHistory(
        string appointmentId, string? fromStatus, string toStatus, string? changedByUserId, string? note, DateTime now)
        => new AppointmentStatusHistoryRecord
        {
            AppointmentId = appointmentId,
            FromStatus = fromStatus,
            ToStatus = toStatus,
            ChangedByUserId = changedByUserId,
            Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
            CreatedAtUtc = now,
        };
}
