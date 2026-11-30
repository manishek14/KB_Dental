using Banafsheh.Appointment.Indexes;
using OrchardCore.Data.Migration;
using YesSql.Sql;

namespace Banafsheh.Appointment.Migrations;

/// <summary>
/// Data migrations for Banafsheh.Appointment: map index tables for appointments,
/// appointment requests and status history. Records themselves are YesSql documents.
/// </summary>
public class Migrations : DataMigration
{
    public async Task<int> CreateAsync()
    {
        await SchemaBuilder.CreateMapIndexTableAsync<AppointmentIndex>(table => table
            .Column<string>(nameof(AppointmentIndex.AppointmentId), c => c.WithLength(64))
            .Column<string>(nameof(AppointmentIndex.PatientUserId), c => c.WithLength(64))
            .Column<string>(nameof(AppointmentIndex.DoctorUserId), c => c.WithLength(64))
            .Column<string>(nameof(AppointmentIndex.Status), c => c.WithLength(32))
            .Column<DateTime>(nameof(AppointmentIndex.StartTime), c => { })
        );

        await SchemaBuilder.AlterIndexTableAsync<AppointmentIndex>(table => table
            .CreateIndex("IDX_BanafshehAppointmentIndex_DocumentId",
                "DocumentId",
                nameof(AppointmentIndex.AppointmentId),
                nameof(AppointmentIndex.PatientUserId),
                nameof(AppointmentIndex.DoctorUserId),
                nameof(AppointmentIndex.Status),
                nameof(AppointmentIndex.StartTime))
        );

        await SchemaBuilder.CreateMapIndexTableAsync<AppointmentRequestIndex>(table => table
            .Column<string>(nameof(AppointmentRequestIndex.RequestId), c => c.WithLength(64))
            .Column<string>(nameof(AppointmentRequestIndex.PatientUserId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<AppointmentRequestIndex>(table => table
            .CreateIndex("IDX_BanafshehAppointmentRequestIndex_DocumentId",
                "DocumentId",
                nameof(AppointmentRequestIndex.RequestId),
                nameof(AppointmentRequestIndex.PatientUserId))
        );

        await SchemaBuilder.CreateMapIndexTableAsync<AppointmentStatusHistoryIndex>(table => table
            .Column<string>(nameof(AppointmentStatusHistoryIndex.AppointmentId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<AppointmentStatusHistoryIndex>(table => table
            .CreateIndex("IDX_BanafshehAppointmentStatusHistoryIndex_DocumentId",
                "DocumentId",
                nameof(AppointmentStatusHistoryIndex.AppointmentId))
        );

        return 1;
    }
}
