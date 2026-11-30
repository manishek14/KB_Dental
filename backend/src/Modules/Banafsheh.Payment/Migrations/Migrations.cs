using Banafsheh.Payment.Indexes;
using OrchardCore.Data.Migration;
using YesSql.Sql;

namespace Banafsheh.Payment.Migrations;

/// <summary>
/// Data migrations for Banafsheh.Payment: map index tables for invoices and
/// payments. Records themselves are YesSql documents.
/// </summary>
public class Migrations : DataMigration
{
    public async Task<int> CreateAsync()
    {
        await SchemaBuilder.CreateMapIndexTableAsync<InvoiceIndex>(table => table
            .Column<string>(nameof(InvoiceIndex.InvoiceId), c => c.WithLength(64))
            .Column<string>(nameof(InvoiceIndex.UserId), c => c.WithLength(64))
            .Column<string>(nameof(InvoiceIndex.AppointmentId), c => c.WithLength(64))
            .Column<string>(nameof(InvoiceIndex.Status), c => c.WithLength(32))
            .Column<string>(nameof(InvoiceIndex.Number), c => c.WithLength(32))
            .Column<DateTime>(nameof(InvoiceIndex.CreatedAtUtc))
        );

        await SchemaBuilder.AlterIndexTableAsync<InvoiceIndex>(table => table
            .CreateIndex("IDX_BanafshehInvoiceIndex_DocumentId",
                "DocumentId", "InvoiceId", "UserId", "AppointmentId", "Status", "Number")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<PaymentIndex>(table => table
            .Column<string>(nameof(PaymentIndex.InvoiceId), c => c.WithLength(64))
            .Column<string>(nameof(PaymentIndex.PaymentId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<PaymentIndex>(table => table
            .CreateIndex("IDX_BanafshehPaymentIndex_DocumentId",
                "DocumentId", "InvoiceId", "PaymentId")
        );

        return 1;
    }
}
