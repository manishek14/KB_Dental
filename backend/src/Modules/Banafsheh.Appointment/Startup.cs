using Banafsheh.Appointment.Indexes;
using Banafsheh.Appointment.Services;
using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Data;
using OrchardCore.Modules;
using OrchardCore.Data.Migration;

namespace Banafsheh.Appointment;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Appointment: registers the
/// index providers, the appointment service and the patient dashboard service.
/// </summary>
public class Startup : StartupBase
{
    public override void ConfigureServices(IServiceCollection services)
    {
        services.AddDataMigration<Banafsheh.Appointment.Migrations.Migrations>();
        services.AddIndexProvider<AppointmentIndexProvider>();
        services.AddIndexProvider<AppointmentRequestIndexProvider>();
        services.AddIndexProvider<AppointmentStatusHistoryIndexProvider>();

        services.AddScoped<IAppointmentService, AppointmentService>();
        services.AddScoped<IPatientDashboardService, PatientDashboardService>();
        services.AddScoped<Banafsheh.Shared.Abstractions.IAppointmentOccupancyProvider, AppointmentOccupancyProvider>();

        // Idempotent demo-data seeding on shell activation.
        services.AddScoped<OrchardCore.Modules.IModularTenantEvents, AppointmentSeeder>();
    }
}
