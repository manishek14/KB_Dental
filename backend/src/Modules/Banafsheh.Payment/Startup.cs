using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Modules;

namespace Banafsheh.Payment;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Payment.
/// Registers services, drivers, handlers and migrations of this module.
/// </summary>
public class Startup : StartupBase
{
    public override string Name => "Banafsheh.Payment";

    public override void ConfigureServices(IServiceCollection services)
    {
        // TODO: Register module services here, e.g.:
        // services.AddScoped<IPaymentService, PaymentService>();
    }
}
