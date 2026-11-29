using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Modules;

namespace Banafsheh.Appointment;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Appointment.
/// Registers services, drivers, handlers and migrations of this module.
/// </summary>
public class Startup : StartupBase
{
    public override string Name => "Banafsheh.Appointment";

    public override void ConfigureServices(IServiceCollection services)
    {
        // TODO: Register module services here, e.g.:
        // services.AddScoped<IAppointmentService, AppointmentService>();
    }
}
