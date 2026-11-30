namespace Banafsheh.Shared.Abstractions;

/// <summary>A message inside a support ticket.</summary>
public record TicketMessageDto(
    string Id,
    string? SenderUserId,
    string AuthorName,
    bool IsStaff,
    string Body,
    IReadOnlyList<AttachmentInfoDto> Attachments,
    DateTime CreatedAtUtc);

/// <summary>Metadata of a stored file attachment (content itself is never returned in listings).</summary>
public record AttachmentInfoDto(
    string Id,
    string FileName,
    string ContentType,
    long SizeBytes);

/// <summary>A support ticket.</summary>
public record TicketDto(
    string Id,
    string Number,
    string? UserId,
    string? GuestEmail,
    string Subject,
    string Status,
    string Priority,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

/// <summary>
/// Support ticket service, implemented by Banafsheh.Support and consumed by
/// the patient dashboard aggregator in Banafsheh.Appointment.
/// </summary>
public interface ITicketService
{
    Task<TicketDto> CreateTicketAsync(string? userId, string? guestEmail, string subject, string? body,
        TicketPriority priority = TicketPriority.Normal);

    Task<IReadOnlyList<TicketDto>> GetTicketsForUserAsync(string userId);

    Task<IReadOnlyList<TicketDto>> GetAllTicketsAsync(int page, int pageSize, string? status);

    Task<TicketDto?> GetTicketAsync(string ticketId);

    Task<IReadOnlyList<TicketMessageDto>> GetMessagesAsync(string ticketId);

    /// <summary>Adds a message. File streams must respect the 10MB / 5-file limits.</summary>
    Task<TicketMessageDto> AddMessageAsync(string ticketId, string? senderUserId, string authorName,
        bool isStaff, string body,
        IReadOnlyList<(string FileName, string ContentType, byte[] Content)> attachments);

    Task<bool> ChangeStatusAsync(string ticketId, TicketStatus status, string? changedByUserId);
}
