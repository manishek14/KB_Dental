using Banafsheh.Identity.Indexes;
using OrchardCore.Data.Migration;
using YesSql.Sql;

namespace Banafsheh.Identity.Migrations;

/// <summary>
/// Data migrations for Banafsheh.Identity: map index tables for patient profiles,
/// refresh tokens and OTP codes. Records themselves are YesSql documents.
/// </summary>
public class Migrations : DataMigration
{
    public async Task<int> CreateAsync()
    {
        await SchemaBuilder.CreateMapIndexTableAsync<PatientProfileIndex>(table => table
            .Column<string>(nameof(PatientProfileIndex.UserId), c => c.WithLength(64))
            .Column<string>(nameof(PatientProfileIndex.NormalizedPhoneNumber), c => c.WithLength(32))
            .Column<bool>(nameof(PatientProfileIndex.IsVerified))
        );

        await SchemaBuilder.AlterIndexTableAsync<PatientProfileIndex>(table => table
            .CreateIndex("IDX_BanafshehPatientProfileIndex_DocumentId",
                "DocumentId", "UserId", "NormalizedPhoneNumber")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<RefreshTokenIndex>(table => table
            .Column<string>(nameof(RefreshTokenIndex.UserId), c => c.WithLength(64))
            .Column<string>(nameof(RefreshTokenIndex.TokenHash), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<RefreshTokenIndex>(table => table
            .CreateIndex("IDX_BanafshehRefreshTokenIndex_DocumentId",
                "DocumentId", "UserId", "TokenHash")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<OtpCodeIndex>(table => table
            .Column<string>(nameof(OtpCodeIndex.DestinationType), c => c.WithLength(16))
            .Column<string>(nameof(OtpCodeIndex.DestinationValue), c => c.WithLength(128))
            .Column<string>(nameof(OtpCodeIndex.Purpose), c => c.WithLength(32))
        );

        await SchemaBuilder.AlterIndexTableAsync<OtpCodeIndex>(table => table
            .CreateIndex("IDX_BanafshehOtpCodeIndex_DocumentId",
                "DocumentId", "DestinationType", "DestinationValue", "Purpose")
        );

        return 1;
    }
}
