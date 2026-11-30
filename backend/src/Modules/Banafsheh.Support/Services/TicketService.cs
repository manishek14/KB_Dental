using System.Globalization;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Banafsheh.Support.Indexes;
using Banafsheh.Support.Models;
using Microsoft.Extensions.Logging;
using YesSql;

namespace Banafsheh.Support.Services;

/// <summary>
/// Produces sequential ticket numbers ("TKT-1001", "TKT-1002", ...). Scans the
/// highest existing "TKT-" number and returns max + 1; falls back to count + 1000
/// when no numbered ticket exists yet or no number could be parsed.
/// </summary>
internal static class TicketNumbers
{
    public static async Task<string> NextAsync(ISession session)
    {
        var max = 0;

        var indexes = await session.QueryIndex<TicketIndex>().ListAsync();
        foreach (var index in indexes)
        {
            if (index.Number.Length > 4
                && index.Number.StartsWith("TKT-", StringComparison.Ordinal)
                && int.TryParse(index.Number.AsSpan(4), NumberStyles.Integer, CultureInfo.InvariantCulture, out var value)
                && value > max)
            {
                max = value;
            }
        }

        if (max == 0)
        {
            var count = await session.Query<TicketRecord, TicketIndex>().CountAsync();
            max = 1000 + count;
        }

        return $"TKT-{max + 1}";
    }
}

/// <summary>
/// Support ticket bookkeeping: ticket creation (guests and patients), message
/// threads with file attachments stored in the database, status changes and
/// patient notifications on staff replies.
/// </summary>
public class TicketService : ITicketService
{
    private const int MaxPageSize = 100;

    private readonly ISession _session;
    private readonly INotificationService _notificationService;
    private readonly ILogger<TicketService> _logger;

    public TicketService(ISession session, INotificationService notificationService, ILogger<TicketService> logger)
    {
        _session = session;
        _notificationService = notificationService;
        _logger = logger;
    }

    // ----- ITicketService -----

    public async Task<TicketDto> CreateTicketAsync(string? userId, string? guestEmail, string subject, string? body,
        TicketPriority priority = TicketPriority.Normal)
    {
        if (string.IsNullOrWhiteSpace(subject))
        {
            throw new ArgumentException("Subject is required.", nameof(subject));
        }

        var now = DateTime.UtcNow;

        var ticket = new TicketRecord
        {
            TicketId = Guid.NewGuid().ToString("N"),
            Number = await TicketNumbers.NextAsync(_session),
            UserId = string.IsNullOrWhiteSpace(userId) ? null : userId.Trim(),
            GuestEmail = string.IsNullOrWhiteSpace(guestEmail) ? null : guestEmail.Trim(),
            Subject = subject.Trim(),
            Status = TicketStatus.Open.ToString(),
            Priority = priority.ToString(),
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
        };

        await _session.SaveAsync(ticket);

        if (!string.IsNullOrWhiteSpace(body))
        {
            await _session.SaveAsync(new TicketMessageRecord
            {
                TicketId = ticket.TicketId,
                SenderUserId = ticket.UserId,
                AuthorName = ticket.UserId ?? ticket.GuestEmail ?? "Guest",
                IsStaff = false,
                Body = body.Trim(),
                CreatedAtUtc = now,
            });
        }

        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Created ticket {Number} ({TicketId}) for {Owner}",
            ticket.Number, ticket.TicketId, ticket.UserId ?? ticket.GuestEmail ?? "guest");

        return MapTicket(ticket);
    }

    public async Task<IReadOnlyList<TicketDto>> GetTicketsForUserAsync(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return [];
        }

        var records = await _session.Query<TicketRecord, TicketIndex>()
            .Where(x => x.UserId == userId)
            .ListAsync();

        return records
            .OrderByDescending(t => t.UpdatedAtUtc ?? t.CreatedAtUtc)
            .ThenByDescending(t => t.Id)
            .Select(MapTicket)
            .ToList();
    }

    public async Task<IReadOnlyList<TicketDto>> GetAllTicketsAsync(int page, int pageSize, string? status)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var query = _session.Query<TicketRecord, TicketIndex>();

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(x => x.Status == status);
        }

        var records = await query.ListAsync();

        return records
            .OrderByDescending(t => t.UpdatedAtUtc ?? t.CreatedAtUtc)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(MapTicket)
            .ToList();
    }

    public async Task<TicketDto?> GetTicketAsync(string ticketId)
    {
        var record = await FindTicketAsync(ticketId);
        return record is null ? null : MapTicket(record);
    }

    public async Task<IReadOnlyList<TicketMessageDto>> GetMessagesAsync(string ticketId)
    {
        var messages = await _session.Query<TicketMessageRecord, TicketMessageIndex>()
            .Where(x => x.TicketId == ticketId)
            .ListAsync();

        var attachments = (await _session.Query<FileAttachmentRecord, FileAttachmentIndex>()
                .Where(x => x.TicketId == ticketId)
                .ListAsync())
            .GroupBy(a => a.MessageId)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<AttachmentInfoDto>)g
                    .OrderBy(a => a.Id)
                    .Select(a => new AttachmentInfoDto(
                        a.Id.ToString(CultureInfo.InvariantCulture),
                        a.FileName,
                        a.ContentType,
                        a.SizeBytes))
                    .ToList());

        return messages
            .OrderBy(m => m.CreatedAtUtc)
            .ThenBy(m => m.Id)
            .Select(m => new TicketMessageDto(
                m.Id.ToString(CultureInfo.InvariantCulture),
                m.SenderUserId,
                m.AuthorName,
                m.IsStaff,
                m.Body,
                attachments.TryGetValue(m.Id.ToString(CultureInfo.InvariantCulture), out var list)
                    ? list
                    : Array.Empty<AttachmentInfoDto>(),
                m.CreatedAtUtc))
            .ToList();
    }

    public async Task<TicketMessageDto> AddMessageAsync(string ticketId, string? senderUserId, string authorName,
        bool isStaff, string body,
        IReadOnlyList<(string FileName, string ContentType, byte[] Content)> attachments)
    {
        var ticket = await FindTicketAsync(ticketId)
            ?? throw new InvalidOperationException("ticket_not_found");

        if (attachments.Count > ClinicConstants.Attachments.MaxCountPerMessage)
        {
            throw new InvalidOperationException("too_many_attachments");
        }

        foreach (var attachment in attachments)
        {
            if (attachment.Content is null || attachment.Content.Length > ClinicConstants.Attachments.MaxSizeBytes)
            {
                throw new InvalidOperationException("attachment_too_large");
            }
        }

        var now = DateTime.UtcNow;

        var message = new TicketMessageRecord
        {
            TicketId = ticket.TicketId,
            SenderUserId = string.IsNullOrWhiteSpace(senderUserId) ? null : senderUserId.Trim(),
            AuthorName = string.IsNullOrWhiteSpace(authorName) ? "Guest" : authorName.Trim(),
            IsStaff = isStaff,
            Body = body?.Trim() ?? string.Empty,
            CreatedAtUtc = now,
        };

        await _session.SaveAsync(message);
        await _session.SaveChangesAsync();

        var messageId = message.Id.ToString(CultureInfo.InvariantCulture);

        var savedAttachments = new List<FileAttachmentRecord>();
        foreach (var (fileName, contentType, content) in attachments)
        {
            var record = new FileAttachmentRecord
            {
                TicketId = ticket.TicketId,
                MessageId = messageId,
                OwnerUserId = message.SenderUserId,
                FileName = string.IsNullOrWhiteSpace(fileName) ? "file" : fileName.Trim(),
                ContentType = string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType,
                SizeBytes = content.Length,
                Content = content,
                CreatedAtUtc = now,
            };

            savedAttachments.Add(record);
            await _session.SaveAsync(record);
        }

        // Ticket bookkeeping: staff replies open a ticket, patient replies wait for the clinic again.
        ticket.UpdatedAtUtc = now;
        if (isStaff && string.Equals(ticket.Status, TicketStatus.Open.ToString(), StringComparison.Ordinal))
        {
            ticket.Status = TicketStatus.InProgress.ToString();
        }
        else if (!isStaff && string.Equals(ticket.Status, TicketStatus.WaitingForPatient.ToString(), StringComparison.Ordinal))
        {
            ticket.Status = TicketStatus.InProgress.ToString();
        }

        await _session.SaveAsync(ticket);
        await _session.SaveChangesAsync();

        var attachmentInfos = savedAttachments
            .Select(a => new AttachmentInfoDto(
                a.Id.ToString(CultureInfo.InvariantCulture),
                a.FileName,
                a.ContentType,
                a.SizeBytes))
            .ToList();

        // Notify the patient when the clinic replies; never fail the reply on notification errors.
        var notifyUserId = ticket.UserId;
        if (isStaff && !string.IsNullOrWhiteSpace(notifyUserId))
        {
            try
            {
                await _notificationService.NotifyUserAsync(
                    notifyUserId,
                    NotificationType.Ticket,
                    $"New reply on ticket {ticket.Number}",
                    $"The clinic replied to your ticket \"{ticket.Subject}\".",
                    $"/dashboard/support?ticket={ticket.TicketId}");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex,
                    "Failed to notify user {UserId} about a reply on ticket {TicketId}",
                    notifyUserId, ticket.TicketId);
            }
        }

        return new TicketMessageDto(
            messageId,
            message.SenderUserId,
            message.AuthorName,
            message.IsStaff,
            message.Body,
            attachmentInfos,
            message.CreatedAtUtc);
    }

    public async Task<bool> ChangeStatusAsync(string ticketId, TicketStatus status, string? changedByUserId)
    {
        var ticket = await FindTicketAsync(ticketId);
        if (ticket is null)
        {
            return false;
        }

        ticket.Status = status.ToString();
        ticket.UpdatedAtUtc = DateTime.UtcNow;

        await _session.SaveAsync(ticket);
        await _session.SaveChangesAsync();

        _logger.LogInformation(
            "Ticket {TicketId} changed to status {Status} by {UserId}",
            ticket.TicketId, ticket.Status, changedByUserId ?? "guest");

        return true;
    }

    // ----- Helpers -----

    private async Task<TicketRecord?> FindTicketAsync(string ticketId)
    {
        if (string.IsNullOrWhiteSpace(ticketId))
        {
            return null;
        }

        return await _session.Query<TicketRecord, TicketIndex>()
            .Where(x => x.TicketId == ticketId)
            .FirstOrDefaultAsync();
    }

    private static TicketDto MapTicket(TicketRecord ticket) => new(
        ticket.TicketId,
        ticket.Number,
        ticket.UserId,
        ticket.GuestEmail,
        ticket.Subject,
        ticket.Status,
        ticket.Priority,
        ticket.CreatedAtUtc,
        ticket.UpdatedAtUtc ?? ticket.CreatedAtUtc);
}
