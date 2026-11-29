using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Modules;

namespace Banafsheh.Clinic;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Clinic.
/// Registers services, drivers, handlers and migrations of this module.
/// </summary>
public class Startup : StartupBase
{
    public override string Name => "Banafsheh.Clinic";

    public override void ConfigureServices(IServiceCollection services)
    {
        // TODO: Register module services here, e.g.:
        // services.AddScoped<IDoctorService, DoctorService>();
    }
}
