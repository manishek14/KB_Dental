using Banafsheh.Shared;

namespace Banafsheh.Payment.Models;

/// <summary>
/// An invoice of the clinic (YesSql document). Created automatically when an
/// appointment is booked, or manually by clinic staff.
/// </summary>
public class InvoiceRecord
{
    public long Id { get; set; }

    /// <summary>Business id (GUID "N") used in URLs and cross-module references.</summary>
    public string InvoiceId { get; set; } = string.Empty;

    /// <summary>Human readable sequential number, e.g. "INV-1001".</summary>
    public string Number { get; set; } = string.Empty;

    /// <summary>Orchard user id of the patient; null for guest / manual invoices.</summary>
    public string? UserId { get; set; }

    /// <summary>AppointmentId of the originating appointment; null for manual invoices.</summary>
    public string? AppointmentId { get; set; }

    public string PatientName { get; set; } = string.Empty;

    public string PatientPhone { get; set; } = string.Empty;

    /// <summary>Total amount due (penalties are added to this for unpaid invoices).</summary>
    public decimal Amount { get; set; }

    /// <summary>Cancellation penalty recorded on the invoice.</summary>
    public decimal PenaltyAmount { get; set; }

    /// <summary>Amount actually paid so far.</summary>
    public decimal PaidAmount { get; set; }

    /// <summary>One of <see cref="InvoiceStatus"/> values (stored as string).</summary>
    public string Status { get; set; } = nameof(InvoiceStatus.Unpaid);

    public string? Description { get; set; }

    public DateTime? DueDateUtc { get; set; }

    public DateTime? PaidAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>
/// A single payment attempt / transaction against an invoice (YesSql document).
/// The "Mock" method stands in for a real payment gateway integration.
/// </summary>
public class PaymentRecord
{
    public const string StatusSucceeded = "Succeeded";
    public const string StatusFailed = "Failed";

    public long Id { get; set; }

    /// <summary>Business id (GUID "N") of the payment transaction.</summary>
    public string PaymentId { get; set; } = string.Empty;

    /// <summary>InvoiceId this payment belongs to.</summary>
    public string InvoiceId { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    /// <summary>One of <see cref="ClinicConstants.PaymentMethods"/> or "Mock".</summary>
    public string Method { get; set; } = "Mock";

    /// <summary>Gateway / operator reference (trace id, receipt number, ...).</summary>
    public string? Reference { get; set; }

    /// <summary>"Succeeded" or "Failed".</summary>
    public string Status { get; set; } = StatusSucceeded;

    public DateTime? PaidAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }
}
