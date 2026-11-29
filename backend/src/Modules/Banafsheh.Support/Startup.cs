using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Modules;

namespace Banafsheh.Support;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Support.
/// Registers services, drivers, handlers and migrations of this module.
/// </summary>
public class Startup : StartupBase
{
    public override string Name => "Banafsheh.Support";

    public override void ConfigureServices(IServiceCollection services)
    {
        // TODO: Register module services here, e.g.:
        // services.AddScoped<ISupportTicketService, SupportTicketService>();
    }
}
