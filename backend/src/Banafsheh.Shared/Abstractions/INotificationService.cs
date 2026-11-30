namespace Banafsheh.Shared.Abstractions;

/// <summary>A user notification.</summary>
public record NotificationDto(
    string Id,
    string Type,
    string Title,
    string Body,
    string? Link,
    bool IsRead,
    DateTime CreatedAtUtc);

/// <summary>
/// Notification service, implemented by Banafsheh.Support and consumed by
/// Identity / Appointment / Payment modules.
/// </summary>
public interface INotificationService
{
    Task NotifyUserAsync(string userId, NotificationType type, string title, string body, string? link = null);

    Task<IReadOnlyList<NotificationDto>> GetForUserAsync(string userId, int page, int pageSize);

    Task<int> GetUnreadCountAsync(string userId);

    Task MarkReadAsync(string userId, string notificationId);

    Task MarkAllReadAsync(string userId);
}
