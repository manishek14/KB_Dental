using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Services;
using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Data;
using OrchardCore.Modules;
using OrchardCore.Data.Migration;

namespace Banafsheh.Clinic;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Clinic.
/// </summary>
public class Startup : StartupBase
{
    public override void ConfigureServices(IServiceCollection services)
    {
        services.AddIndexProvider<DoctorWorkingHourIndexProvider>();
        services.AddDataMigration<Banafsheh.Clinic.Migrations.Migrations>();
        services.AddIndexProvider<TimeSlotIndexProvider>();

        services.AddScoped<IModularTenantEvents, ClinicContentSeeder>();

        services.AddScoped<IClinicService, ClinicService>();
        services.AddScoped<Banafsheh.Shared.Abstractions.ITimeSlotService, TimeSlotService>();
        services.AddScoped<Banafsheh.Shared.Abstractions.IClinicDirectory, ClinicDirectory>();
    }
}
