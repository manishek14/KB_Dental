using System.Security.Claims;
using Banafsheh.Shared.Abstractions;
using Banafsheh.Shared;
using Banafsheh.Support.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banafsheh.Support.Controllers;

/// <summary>
/// Notification REST API for the current JWT user: paged list, unread count,
/// mark one as read and mark all as read.
/// </summary>
[ApiController]
    [IgnoreAntiforgeryToken]
[Route("api/notifications")]
[Produces("application/json")]
public class NotificationsApiController : ControllerBase
{
    private readonly INotificationService _notificationService;

    public NotificationsApiController(INotificationService notificationService)
    {
        _notificationService = notificationService;
    }

    /// <summary>Returns the current user's notifications, newest first (JWT).</summary>
    [HttpGet]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(IReadOnlyList<NotificationDto>), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> GetForUser(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        return Ok(await _notificationService.GetForUserAsync(userId, page, pageSize));
    }

    /// <summary>Returns the current user's unread notification count (JWT).</summary>
    [HttpGet("unread-count")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> UnreadCount()
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        var count = await _notificationService.GetUnreadCountAsync(userId);
        return Ok(new { count });
    }

    /// <summary>Marks one notification of the current user as read (JWT).</summary>
    [HttpPost("{notificationId}/read")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> MarkRead(string notificationId)
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        await _notificationService.MarkReadAsync(userId, notificationId);
        return Ok(new { ok = true });
    }

    /// <summary>Marks all notifications of the current user as read (JWT).</summary>
    [HttpPost("read-all")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> MarkAllRead()
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        await _notificationService.MarkAllReadAsync(userId);
        return Ok(new { ok = true });
    }
}
