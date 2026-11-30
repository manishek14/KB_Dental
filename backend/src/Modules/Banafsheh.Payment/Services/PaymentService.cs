using System.Globalization;
using Banafsheh.Payment.Indexes;
using Banafsheh.Payment.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Microsoft.Extensions.Logging;
using YesSql;

namespace Banafsheh.Payment.Services;

/// <summary>Maps invoice documents to the shared <see cref="InvoiceDto"/>.</summary>
internal static class InvoiceMapper
{
    public static InvoiceDto ToDto(InvoiceRecord invoice) => new(
        invoice.InvoiceId,
        invoice.Number,
        invoice.UserId,
        invoice.AppointmentId,
        invoice.PatientName,
        invoice.PatientPhone,
        invoice.Amount,
        invoice.PenaltyAmount,
        invoice.PaidAmount,
        invoice.Status,
        invoice.Description,
        invoice.DueDateUtc,
        invoice.PaidAtUtc,
        invoice.CreatedAtUtc);
}

/// <summary>
/// Produces sequential invoice numbers ("INV-1001", "INV-1002", ...). Scans the
/// highest existing "INV-" number and returns max + 1; falls back to count + 1001
/// when no numbered invoice exists yet.
/// </summary>
internal static class InvoiceNumbers
{
    public static async Task<string> NextAsync(ISession session)
    {
        var max = 0;

        var indexes = await session.QueryIndex<InvoiceIndex>().ListAsync();
        foreach (var index in indexes)
        {
            if (index.Number.Length > 4
                && index.Number.StartsWith("INV-", StringComparison.Ordinal)
                && int.TryParse(index.Number.AsSpan(4), NumberStyles.Integer, CultureInfo.InvariantCulture, out var value)
                && value > max)
            {
                max = value;
            }
        }

        if (max == 0)
        {
            var count = await session.Query<InvoiceRecord, InvoiceIndex>().CountAsync();
            max = 1000 + count;
        }

        return $"INV-{max + 1}";
    }
}

/// <summary>
/// Invoice/payment bookkeeping: appointment invoices, cancellation penalties
/// and refunds, and invoice queries. Consumed by Banafsheh.Appointment.
/// </summary>
public class PaymentService : IPaymentService
{
    public const string MethodMock = "Mock";
    public const int InvoiceDueDays = 7;

    private const int MaxPageSize = 100;

    private readonly ISession _session;
    private readonly ILogger<PaymentService> _logger;

    public PaymentService(ISession session, ILogger<PaymentService> logger)
    {
        _session = session;
        _logger = logger;
    }

    // ----- IPaymentService -----

    /// <summary>
    /// Creates the invoice for an appointment if it does not exist yet; if it
    /// exists and is still unpaid, the amount is updated in place.
    /// </summary>
    public async Task EnsureAppointmentInvoiceAsync(
        string appointmentId, string? userId, string patientName, string patientPhone,
        decimal amount, string? description)
    {
        if (string.IsNullOrWhiteSpace(appointmentId))
        {
            throw new ArgumentException("Appointment id is required.", nameof(appointmentId));
        }

        var now = DateTime.UtcNow;

        var existing = await _session.Query<InvoiceRecord, InvoiceIndex>()
            .Where(x => x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        if (existing is not null)
        {
            if (string.Equals(existing.Status, InvoiceStatus.Unpaid.ToString(), StringComparison.Ordinal))
            {
                existing.Amount = amount;
                existing.UpdatedAtUtc = now;

                await _session.SaveAsync(existing);
                await _session.SaveChangesAsync();
            }

            return;
        }

        var invoice = new InvoiceRecord
        {
            InvoiceId = Guid.NewGuid().ToString("N"),
            Number = await InvoiceNumbers.NextAsync(_session),
            UserId = string.IsNullOrWhiteSpace(userId) ? null : userId.Trim(),
            AppointmentId = appointmentId,
            PatientName = patientName?.Trim() ?? string.Empty,
            PatientPhone = patientPhone?.Trim() ?? string.Empty,
            Amount = amount,
            PenaltyAmount = 0m,
            PaidAmount = 0m,
            Status = InvoiceStatus.Unpaid.ToString(),
            Description = description,
            DueDateUtc = now.AddDays(InvoiceDueDays),
            CreatedAtUtc = now,
        };

        await _session.SaveAsync(invoice);
        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Created invoice {Number} ({InvoiceId}) for appointment {AppointmentId}, amount {Amount}",
            invoice.Number, invoice.InvoiceId, appointmentId, amount);
    }

    /// <summary>
    /// Applies a cancellation to the appointment's invoice: records the penalty.
    /// Paid invoices are moved to Refunded / PartiallyRefunded; unpaid invoices
    /// get the penalty added to the outstanding amount. Missing invoices are ignored.
    /// </summary>
    public async Task ApplyCancellationAsync(string appointmentId, decimal penaltyAmount, decimal refundAmount)
    {
        if (string.IsNullOrWhiteSpace(appointmentId))
        {
            return;
        }

        var invoice = await _session.Query<InvoiceRecord, InvoiceIndex>()
            .Where(x => x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        if (invoice is null)
        {
            _logger.LogInformation(
                "No invoice found for cancelled appointment {AppointmentId}; skipping cancellation bookkeeping",
                appointmentId);
            return;
        }

        var now = DateTime.UtcNow;

        invoice.PenaltyAmount += penaltyAmount;

        if (string.Equals(invoice.Status, InvoiceStatus.Paid.ToString(), StringComparison.Ordinal))
        {
            invoice.Status = refundAmount < invoice.PaidAmount
                ? InvoiceStatus.PartiallyRefunded.ToString()
                : InvoiceStatus.Refunded.ToString();
        }
        else if (string.Equals(invoice.Status, InvoiceStatus.Unpaid.ToString(), StringComparison.Ordinal)
                 || string.Equals(invoice.Status, InvoiceStatus.Pending.ToString(), StringComparison.Ordinal))
        {
            // Not paid yet: the patient pays the penalty as part of the outstanding amount.
            invoice.Amount += penaltyAmount;
        }

        invoice.UpdatedAtUtc = now;

        await _session.SaveAsync(invoice);
        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Applied cancellation to invoice {Number} ({InvoiceId}): penalty {Penalty}, refund {Refund}, status {Status}",
            invoice.Number, invoice.InvoiceId, penaltyAmount, refundAmount, invoice.Status);
    }

    public async Task<IReadOnlyList<InvoiceDto>> GetInvoicesForUserAsync(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return [];
        }

        var records = await _session.Query<InvoiceRecord, InvoiceIndex>()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ListAsync();

        return records.Select(InvoiceMapper.ToDto).ToList();
    }

    public async Task<IReadOnlyList<InvoiceDto>> GetUnpaidForUserAsync(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return [];
        }

        var unpaid = InvoiceStatus.Unpaid.ToString();
        var pending = InvoiceStatus.Pending.ToString();

        var records = await _session.Query<InvoiceRecord, InvoiceIndex>()
            .Where(x => x.UserId == userId && (x.Status == unpaid || x.Status == pending))
            .OrderByDescending(x => x.CreatedAtUtc)
            .ListAsync();

        return records.Select(InvoiceMapper.ToDto).ToList();
    }

    public async Task<IReadOnlyList<InvoiceDto>> GetAllInvoicesAsync(int page, int pageSize, string? status)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var query = _session.Query<InvoiceRecord, InvoiceIndex>();

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(x => x.Status == status);
        }

        var records = await query
            .OrderByDescending(x => x.CreatedAtUtc)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .ListAsync();

        return records.Select(InvoiceMapper.ToDto).ToList();
    }
}

/// <summary>
/// Staff/controller-level operations: single invoice lookup, marking invoices
/// paid (mock gateway) and manual invoice creation.
/// </summary>
public class PaymentOperations
{
    private readonly ISession _session;
    private readonly ILogger<PaymentOperations> _logger;

    public PaymentOperations(ISession session, ILogger<PaymentOperations> logger)
    {
        _session = session;
        _logger = logger;
    }

    /// <summary>Returns a single invoice by its business id, or null.</summary>
    public async Task<InvoiceDto?> GetInvoiceAsync(string invoiceId)
    {
        var record = await FindInvoiceAsync(invoiceId);
        return record is null ? null : InvoiceMapper.ToDto(record);
    }

    /// <summary>
    /// Marks an invoice paid: sets PaidAmount/Status/PaidAtUtc and records a
    /// succeeded PaymentRecord. Returns the updated invoice, or null when unknown.
    /// </summary>
    public async Task<InvoiceDto?> MarkPaidAsync(string invoiceId, decimal amount, string method, string? reference)
    {
        var record = await FindInvoiceAsync(invoiceId);

        if (record is null)
        {
            return null;
        }

        var now = DateTime.UtcNow;

        var payment = new PaymentRecord
        {
            PaymentId = Guid.NewGuid().ToString("N"),
            InvoiceId = record.InvoiceId,
            Amount = amount,
            Method = string.IsNullOrWhiteSpace(method) ? PaymentService.MethodMock : method.Trim(),
            Reference = string.IsNullOrWhiteSpace(reference) ? null : reference.Trim(),
            Status = PaymentRecord.StatusSucceeded,
            PaidAtUtc = now,
            CreatedAtUtc = now,
        };

        record.PaidAmount = amount;
        record.Status = InvoiceStatus.Paid.ToString();
        record.PaidAtUtc = now;
        record.UpdatedAtUtc = now;

        await _session.SaveAsync(record);
        await _session.SaveAsync(payment);
        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Invoice {Number} ({InvoiceId}) paid: {Amount} via {Method}",
            record.Number, record.InvoiceId, amount, payment.Method);

        return InvoiceMapper.ToDto(record);
    }

    /// <summary>Creates a staff-entered invoice without an appointment.</summary>
    public async Task<InvoiceDto> CreateManualInvoiceAsync(
        string? userId, string patientName, string patientPhone, decimal amount, string? description)
    {
        var now = DateTime.UtcNow;

        var invoice = new InvoiceRecord
        {
            InvoiceId = Guid.NewGuid().ToString("N"),
            Number = await InvoiceNumbers.NextAsync(_session),
            UserId = string.IsNullOrWhiteSpace(userId) ? null : userId.Trim(),
            AppointmentId = null,
            PatientName = patientName.Trim(),
            PatientPhone = patientPhone.Trim(),
            Amount = amount,
            PenaltyAmount = 0m,
            PaidAmount = 0m,
            Status = InvoiceStatus.Unpaid.ToString(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            DueDateUtc = now.AddDays(PaymentService.InvoiceDueDays),
            CreatedAtUtc = now,
        };

        await _session.SaveAsync(invoice);
        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Created manual invoice {Number} ({InvoiceId}) for {PatientName}, amount {Amount}",
            invoice.Number, invoice.InvoiceId, invoice.PatientName, amount);

        return InvoiceMapper.ToDto(invoice);
    }

    private async Task<InvoiceRecord?> FindInvoiceAsync(string invoiceId)
    {
        if (string.IsNullOrWhiteSpace(invoiceId))
        {
            return null;
        }

        return await _session.Query<InvoiceRecord, InvoiceIndex>()
            .Where(x => x.InvoiceId == invoiceId)
            .FirstOrDefaultAsync();
    }
}
