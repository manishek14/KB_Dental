using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using OrchardCore.Data.Migration;
using Banafsheh.Shared;
using OrchardCore.ContentManagement.Metadata;
using OrchardCore.ContentManagement.Metadata.Settings;
using YesSql.Sql;

namespace Banafsheh.Clinic.Migrations;

/// <summary>
/// Data migrations for Banafsheh.Clinic: defines the Service and Doctor content
/// types (field-based so they are editable in the real Orchard admin UI) and the
/// working-hour / time-slot index tables.
/// Demo content seeding lives in <see cref="Services.ClinicContentSeeder"/> so
/// it runs at shell activation — after ALL core tables exist — and never
/// depends on recipe/migration ordering.
/// </summary>
public class Migrations : DataMigration
{
    private readonly IContentDefinitionManager _contentDefinitionManager;

    public Migrations(IContentDefinitionManager contentDefinitionManager)
    {
        _contentDefinitionManager = contentDefinitionManager;
    }

    public async Task<int> CreateAsync()
    {
        // ----- Index tables -----

        await SchemaBuilder.CreateMapIndexTableAsync<DoctorWorkingHourIndex>(table => table
            .Column<string>(nameof(DoctorWorkingHourIndex.DoctorUserId), c => c.WithLength(64))
            .Column<int>(nameof(DoctorWorkingHourIndex.DayOfWeek))
            .Column<bool>(nameof(DoctorWorkingHourIndex.IsEnabled))
        );

        await SchemaBuilder.AlterIndexTableAsync<DoctorWorkingHourIndex>(table => table
            .CreateIndex("IDX_BanafshehWorkingHourIndex_DocumentId",
                "DocumentId", "DoctorUserId", "DayOfWeek")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<TimeSlotIndex>(table => table
            .Column<string>(nameof(TimeSlotIndex.DoctorUserId), c => c.WithLength(64))
            .Column<string>(nameof(TimeSlotIndex.Date), c => c.WithLength(10))
            .Column<int>(nameof(TimeSlotIndex.StartMinutes))
            .Column<bool>(nameof(TimeSlotIndex.IsBooked))
            .Column<string>(nameof(TimeSlotIndex.AppointmentId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<TimeSlotIndex>(table => table
            .CreateIndex("IDX_BanafshehTimeSlotIndex_DocumentId",
                "DocumentId", "DoctorUserId", "Date", "StartMinutes")
        );

        // ----- Content definitions -----

        await _contentDefinitionManager.AlterPartDefinitionAsync("ServicePart", part => part
            .Attachable()
            .WithDescription("Clinic service details (duration, price, description, icon).")
            .WithField("DurationMinutes", field => field
                .OfType("NumericField")
                .WithDisplayName("Duration (minutes)"))
            .WithField("Price", field => field
                .OfType("NumericField")
                .WithDisplayName("Price (Toman)"))
            .WithField("ShortDescription", field => field
                .OfType("TextField")
                .WithDisplayName("Short description"))
            .WithField("Icon", field => field
                .OfType("TextField")
                .WithDisplayName("Icon"))
        );

        await _contentDefinitionManager.AlterTypeDefinitionAsync(ClinicConstants.ContentTypes.Service, type => type
            .DisplayedAs("Service")
            .Listable()
            .Creatable()
            .Draftable()
            .Securable()
            .WithPart("TitlePart", part => part.WithPosition("1").WithDisplayName("Title"))
            .WithPart("ServicePart", part => part.WithPosition("2").WithDisplayName("Service details"))
        );

        await _contentDefinitionManager.AlterPartDefinitionAsync("DoctorProfilePart", part => part
            .Attachable()
            .WithDescription("Doctor profile (linked user, specialty, bio, pricing).")
            .WithField("LinkedUser", field => field
                .OfType("UserPickerField")
                .WithDisplayName("Linked user"))
            .WithField("Specialty", field => field
                .OfType("TextField")
                .WithDisplayName("Specialty"))
            .WithField("SubSpecialty", field => field
                .OfType("TextField")
                .WithDisplayName("Sub-specialty"))
            .WithField("Bio", field => field
                .OfType("TextField")
                .WithDisplayName("Biography"))
            .WithField("ExperienceYears", field => field
                .OfType("NumericField")
                .WithDisplayName("Experience (years)"))
            .WithField("PricePerVisit", field => field
                .OfType("NumericField")
                .WithDisplayName("Price per visit (Toman)"))
            .WithField("PhotoUrl", field => field
                .OfType("TextField")
                .WithDisplayName("Photo URL"))
        );

        await _contentDefinitionManager.AlterTypeDefinitionAsync(ClinicConstants.ContentTypes.Doctor, type => type
            .DisplayedAs("Doctor")
            .Listable()
            .Creatable()
            .Draftable()
            .Securable()
            .WithPart("TitlePart", part => part.WithPosition("1").WithDisplayName("Full name"))
            .WithPart("DoctorProfilePart", part => part.WithPosition("2").WithDisplayName("Doctor profile"))
        );

        return 1;
    }
}