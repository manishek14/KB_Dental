using Banafsheh.Payment.Models;
using YesSql.Indexes;

namespace Banafsheh.Payment.Indexes;

public class InvoiceIndex : MapIndex
{
    public string InvoiceId { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string AppointmentId { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string Number { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
}

public class PaymentIndex : MapIndex
{
    public string InvoiceId { get; set; } = string.Empty;
    public string PaymentId { get; set; } = string.Empty;
}

public class InvoiceIndexProvider : IndexProvider<InvoiceRecord>
{
    public override void Describe(DescribeContext<InvoiceRecord> context)
    {
        context.For<InvoiceIndex>()
            .Map(invoice => new InvoiceIndex
            {
                InvoiceId = invoice.InvoiceId,
                UserId = invoice.UserId ?? string.Empty,
                AppointmentId = invoice.AppointmentId ?? string.Empty,
                Status = invoice.Status,
                Number = invoice.Number,
                CreatedAtUtc = invoice.CreatedAtUtc,
            });
    }
}

public class PaymentIndexProvider : IndexProvider<PaymentRecord>
{
    public override void Describe(DescribeContext<PaymentRecord> context)
    {
        context.For<PaymentIndex>()
            .Map(payment => new PaymentIndex
            {
                InvoiceId = payment.InvoiceId,
                PaymentId = payment.PaymentId,
            });
    }
}
