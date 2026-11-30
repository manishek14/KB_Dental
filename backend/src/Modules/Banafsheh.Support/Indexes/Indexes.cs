using Banafsheh.Support.Models;
using YesSql.Indexes;

namespace Banafsheh.Support.Indexes;

/// <summary>Map index over <see cref="TicketRecord"/>.</summary>
public class TicketIndex : MapIndex
{
    public string TicketId { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string Number { get; set; } = string.Empty;
}

/// <summary>Map index over <see cref="TicketMessageRecord"/>.</summary>
public class TicketMessageIndex : MapIndex
{
    public string TicketId { get; set; } = string.Empty;
    public string SenderUserId { get; set; } = string.Empty;
}

/// <summary>Map index over <see cref="FileAttachmentRecord"/>.</summary>
public class FileAttachmentIndex : MapIndex
{
    public string TicketId { get; set; } = string.Empty;
    public string MessageId { get; set; } = string.Empty;
}

/// <summary>Map index over <see cref="NotificationRecord"/>.</summary>
public class NotificationIndex : MapIndex
{
    public string UserId { get; set; } = string.Empty;
    public bool IsRead { get; set; }
    public string Type { get; set; } = string.Empty;
}

public class TicketIndexProvider : IndexProvider<TicketRecord>
{
    public override void Describe(DescribeContext<TicketRecord> context)
    {
        context.For<TicketIndex>()
            .Map(ticket => new TicketIndex
            {
                TicketId = ticket.TicketId,
                UserId = ticket.UserId ?? string.Empty,
                Status = ticket.Status,
                Number = ticket.Number,
            });
    }
}

public class TicketMessageIndexProvider : IndexProvider<TicketMessageRecord>
{
    public override void Describe(DescribeContext<TicketMessageRecord> context)
    {
        context.For<TicketMessageIndex>()
            .Map(message => new TicketMessageIndex
            {
                TicketId = message.TicketId,
                SenderUserId = message.SenderUserId ?? string.Empty,
            });
    }
}

public class FileAttachmentIndexProvider : IndexProvider<FileAttachmentRecord>
{
    public override void Describe(DescribeContext<FileAttachmentRecord> context)
    {
        context.For<FileAttachmentIndex>()
            .Map(attachment => new FileAttachmentIndex
            {
                TicketId = attachment.TicketId,
                MessageId = attachment.MessageId,
            });
    }
}

public class NotificationIndexProvider : IndexProvider<NotificationRecord>
{
    public override void Describe(DescribeContext<NotificationRecord> context)
    {
        context.For<NotificationIndex>()
            .Map(notification => new NotificationIndex
            {
                UserId = notification.UserId,
                IsRead = notification.IsRead,
                Type = notification.Type,
            });
    }
}
