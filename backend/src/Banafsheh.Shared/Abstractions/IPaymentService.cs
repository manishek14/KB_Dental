namespace Banafsheh.Shared.Abstractions;

/// <summary>An invoice of the clinic.</summary>
public record InvoiceDto(
    string Id,
    string Number,
    string? UserId,
    string? AppointmentId,
    string PatientName,
    string PatientPhone,
    decimal Amount,
    decimal PenaltyAmount,
    decimal PaidAmount,
    string Status,
    string? Description,
    DateTime? DueDateUtc,
    DateTime? PaidAtUtc,
    DateTime CreatedAtUtc);

/// <summary>
/// Payment/invoice service, implemented by Banafsheh.Payment and consumed by
/// Banafsheh.Appointment (cancellation penalties) and the frontend.
/// </summary>
public interface IPaymentService
{
    /// <summary>
    /// Creates the invoice for an appointment if it does not exist yet.
    /// </summary>
    Task EnsureAppointmentInvoiceAsync(
        string appointmentId, string? userId, string patientName, string patientPhone,
        decimal amount, string? description);

    /// <summary>
    /// Applies a cancellation to the appointment's invoice: records the penalty and
    /// the refundable amount. Used by Banafsheh.Appointment when an appointment is cancelled.
    /// </summary>
    Task ApplyCancellationAsync(string appointmentId, decimal penaltyAmount, decimal refundAmount);

    Task<IReadOnlyList<InvoiceDto>> GetInvoicesForUserAsync(string userId);

    Task<IReadOnlyList<InvoiceDto>> GetAllInvoicesAsync(int page, int pageSize, string? status);

    Task<IReadOnlyList<InvoiceDto>> GetUnpaidForUserAsync(string userId);
}
