using Banafsheh.Payment.Indexes;
using Banafsheh.Payment.Services;
using Banafsheh.Shared.Abstractions;
using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Data;
using OrchardCore.Modules;
using OrchardCore.Data.Migration;

namespace Banafsheh.Payment;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Payment: registers the invoice
/// and payment index providers, the shared IPaymentService and the
/// controller-level payment operations.
/// </summary>
public class Startup : StartupBase
{
    public override void ConfigureServices(IServiceCollection services)
    {
        services.AddDataMigration<Banafsheh.Payment.Migrations.Migrations>();
        services.AddIndexProvider<InvoiceIndexProvider>();
        services.AddIndexProvider<PaymentIndexProvider>();

        services.AddScoped<IPaymentService, PaymentService>();
        services.AddScoped<PaymentOperations, PaymentOperations>();
    }
}
