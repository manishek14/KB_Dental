using Banafsheh.Support.Indexes;
using OrchardCore.Data.Migration;
using YesSql.Sql;

namespace Banafsheh.Support.Migrations;

/// <summary>
/// Data migrations for Banafsheh.Support: map index tables for tickets, ticket
/// messages, file attachments and notifications. Records themselves are YesSql documents.
/// </summary>
public class Migrations : DataMigration
{
    public async Task<int> CreateAsync()
    {
        await SchemaBuilder.CreateMapIndexTableAsync<TicketIndex>(table => table
            .Column<string>(nameof(TicketIndex.TicketId), c => c.WithLength(64))
            .Column<string>(nameof(TicketIndex.UserId), c => c.WithLength(64))
            .Column<string>(nameof(TicketIndex.Status), c => c.WithLength(32))
            .Column<string>(nameof(TicketIndex.Number), c => c.WithLength(32))
        );

        await SchemaBuilder.AlterIndexTableAsync<TicketIndex>(table => table
            .CreateIndex("IDX_BanafshehTicketIndex_DocumentId",
                "DocumentId", "TicketId", "UserId", "Status", "Number")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<TicketMessageIndex>(table => table
            .Column<string>(nameof(TicketMessageIndex.TicketId), c => c.WithLength(64))
            .Column<string>(nameof(TicketMessageIndex.SenderUserId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<TicketMessageIndex>(table => table
            .CreateIndex("IDX_BanafshehTicketMessageIndex_DocumentId",
                "DocumentId", "TicketId", "SenderUserId")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<FileAttachmentIndex>(table => table
            .Column<string>(nameof(FileAttachmentIndex.TicketId), c => c.WithLength(64))
            .Column<string>(nameof(FileAttachmentIndex.MessageId), c => c.WithLength(64))
        );

        await SchemaBuilder.AlterIndexTableAsync<FileAttachmentIndex>(table => table
            .CreateIndex("IDX_BanafshehFileAttachmentIndex_DocumentId",
                "DocumentId", "TicketId", "MessageId")
        );

        await SchemaBuilder.CreateMapIndexTableAsync<NotificationIndex>(table => table
            .Column<string>(nameof(NotificationIndex.UserId), c => c.WithLength(64))
            .Column<bool>(nameof(NotificationIndex.IsRead))
            .Column<string>(nameof(NotificationIndex.Type), c => c.WithLength(32))
        );

        await SchemaBuilder.AlterIndexTableAsync<NotificationIndex>(table => table
            .CreateIndex("IDX_BanafshehNotificationIndex_DocumentId",
                "DocumentId", "UserId", "IsRead", "Type")
        );

        return 1;
    }
}
