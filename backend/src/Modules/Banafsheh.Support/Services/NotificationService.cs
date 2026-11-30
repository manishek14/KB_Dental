using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Banafsheh.Support.Indexes;
using Banafsheh.Support.Models;
using YesSql;

namespace Banafsheh.Support.Services;

/// <summary>
/// User notifications backed by YesSql documents; consumed by the Support
/// module itself and by the Identity / Appointment / Payment modules.
/// </summary>
public class NotificationService : INotificationService
{
    private const int MaxPageSize = 100;

    private readonly ISession _session;

    public NotificationService(ISession session)
    {
        _session = session;
    }

    // ----- INotificationService -----

    public async Task NotifyUserAsync(string userId, NotificationType type, string title, string body, string? link = null)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return;
        }

        await _session.SaveAsync(new NotificationRecord
        {
            NotificationId = Guid.NewGuid().ToString("N"),
            UserId = userId.Trim(),
            Type = type.ToString(),
            Title = title ?? string.Empty,
            Body = body ?? string.Empty,
            Link = string.IsNullOrWhiteSpace(link) ? null : link.Trim(),
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow,
        });
        await _session.SaveChangesAsync();
    }

    public async Task<IReadOnlyList<NotificationDto>> GetForUserAsync(string userId, int page, int pageSize)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return [];
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var records = await _session.Query<NotificationRecord, NotificationIndex>()
            .Where(x => x.UserId == userId)
            .ListAsync();

        return records
            .OrderByDescending(n => n.CreatedAtUtc)
            .ThenByDescending(n => n.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new NotificationDto(
                n.NotificationId,
                n.Type,
                n.Title,
                n.Body,
                n.Link,
                n.IsRead,
                n.CreatedAtUtc))
            .ToList();
    }

    public async Task<int> GetUnreadCountAsync(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return 0;
        }

        return await _session.Query<NotificationRecord, NotificationIndex>()
            .Where(x => x.UserId == userId && x.IsRead == false)
            .CountAsync();
    }

    public async Task MarkReadAsync(string userId, string notificationId)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(notificationId))
        {
            return;
        }

        var records = await _session.Query<NotificationRecord, NotificationIndex>()
            .Where(x => x.UserId == userId)
            .ListAsync();

        var record = records.FirstOrDefault(n => n.NotificationId == notificationId);
        if (record is null)
        {
            return;
        }

        record.IsRead = true;
        record.ReadAtUtc = DateTime.UtcNow;

        await _session.SaveAsync(record);
        await _session.SaveChangesAsync();
    }

    public async Task MarkAllReadAsync(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return;
        }

        var unread = (await _session.Query<NotificationRecord, NotificationIndex>()
                .Where(x => x.UserId == userId && x.IsRead == false)
                .ListAsync())
            .ToList();

        var now = DateTime.UtcNow;
        foreach (var record in unread)
        {
            record.IsRead = true;
            record.ReadAtUtc = now;
            await _session.SaveAsync(record);
        }

        await _session.SaveChangesAsync();
    }
}
