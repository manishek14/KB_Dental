using Banafsheh.Shared;

namespace Banafsheh.Support.Models;

/// <summary>A support ticket (YesSql document).</summary>
public class TicketRecord
{
    public long Id { get; set; }

    /// <summary>Public ticket id (Guid "N").</summary>
    public string TicketId { get; set; } = string.Empty;

    /// <summary>Human readable sequence number ("TKT-1001", "TKT-1002", ...).</summary>
    public string Number { get; set; } = string.Empty;

    /// <summary>Owning patient user id; null for guest tickets.</summary>
    public string? UserId { get; set; }

    /// <summary>Email supplied by guests when creating a ticket without an account.</summary>
    public string? GuestEmail { get; set; }

    public string Subject { get; set; } = string.Empty;

    /// <summary><see cref="TicketStatus"/> stored as string for document storage.</summary>
    public string Status { get; set; } = nameof(TicketStatus.Open);

    /// <summary><see cref="TicketPriority"/> stored as string for document storage.</summary>
    public string Priority { get; set; } = nameof(TicketPriority.Normal);

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>A message inside a support ticket (YesSql document).</summary>
public class TicketMessageRecord
{
    public long Id { get; set; }

    public string TicketId { get; set; } = string.Empty;

    /// <summary>Sending user id; null when a guest wrote the message.</summary>
    public string? SenderUserId { get; set; }

    public string AuthorName { get; set; } = string.Empty;

    /// <summary>True when the clinic staff wrote the message.</summary>
    public bool IsStaff { get; set; }

    public string Body { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; }
}

/// <summary>
/// A file attached to a ticket message (YesSql document). The binary content is
/// stored in the database; size is limited to ClinicConstants.Attachments.MaxSizeBytes.
/// </summary>
public class FileAttachmentRecord
{
    public long Id { get; set; }

    public string TicketId { get; set; } = string.Empty;

    /// <summary>Id of the owning ticket message (TicketMessageRecord.Id as string).</summary>
    public string MessageId { get; set; } = string.Empty;

    public string? OwnerUserId { get; set; }

    public string FileName { get; set; } = string.Empty;

    public string ContentType { get; set; } = string.Empty;

    public long SizeBytes { get; set; }

    public byte[] Content { get; set; } = [];

    public DateTime CreatedAtUtc { get; set; }
}

/// <summary>A user notification (YesSql document).</summary>
public class NotificationRecord
{
    public long Id { get; set; }

    /// <summary>Public notification id (Guid "N").</summary>
    public string NotificationId { get; set; } = string.Empty;

    public string UserId { get; set; } = string.Empty;

    /// <summary><see cref="NotificationType"/> stored as string for document storage.</summary>
    public string Type { get; set; } = nameof(NotificationType.System);

    public string Title { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    /// <summary>Optional frontend link (e.g. "/dashboard/support?ticket=...").</summary>
    public string? Link { get; set; }

    public bool IsRead { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? ReadAtUtc { get; set; }
}
