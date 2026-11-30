using Banafsheh.Shared.Abstractions;
using Banafsheh.Support.Indexes;
using Banafsheh.Support.Services;
using Microsoft.Extensions.DependencyInjection;
using OrchardCore.Data;
using OrchardCore.Modules;
using OrchardCore.Data.Migration;

namespace Banafsheh.Support;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Support: registers the ticket,
/// message, attachment and notification index providers plus the shared
/// ITicketService and INotificationService implementations.
/// </summary>
public class Startup : StartupBase
{
    public override void ConfigureServices(IServiceCollection services)
    {
        services.AddDataMigration<Banafsheh.Support.Migrations.Migrations>();
        services.AddIndexProvider<TicketIndexProvider>();
        services.AddIndexProvider<TicketMessageIndexProvider>();
        services.AddIndexProvider<FileAttachmentIndexProvider>();
        services.AddIndexProvider<NotificationIndexProvider>();

        services.AddScoped<ITicketService, TicketService>();
        services.AddScoped<INotificationService, NotificationService>();
    }
}
