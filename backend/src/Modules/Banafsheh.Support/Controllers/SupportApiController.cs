using System.Security.Claims;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Banafsheh.Support.Security;
using Banafsheh.Support.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Banafsheh.Support.Controllers;

/// <summary>
/// Support ticket REST API used by the Next.js frontend: guests and logged-in
/// patients can create tickets, read and reply to their own threads; holders
/// of the ManageSupportTickets permission manage all tickets.
/// </summary>
[ApiController]
    [IgnoreAntiforgeryToken]
[Route("api/support")]
[Produces("application/json")]
public class SupportApiController : ControllerBase
{
    private readonly ITicketService _ticketService;
    private readonly IAuthorizationService _authorizationService;

    public SupportApiController(ITicketService ticketService, IAuthorizationService authorizationService)
    {
        _ticketService = ticketService;
        _authorizationService = authorizationService;
    }

    /// <summary>Creates a support ticket (guests welcome; logged-in users own the ticket).</summary>
    [HttpPost("tickets")]
    [ProducesResponseType(typeof(TicketDto), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> CreateTicket([FromBody] CreateTicketInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Subject))
        {
            return BadRequest(new { error = "subject_required" });
        }

        var priority = TicketPriority.Normal;
        if (!string.IsNullOrWhiteSpace(input.Priority))
        {
            if (!Enum.TryParse<TicketPriority>(input.Priority, ignoreCase: true, out var parsed)
                || !Enum.IsDefined(parsed))
            {
                return BadRequest(new { error = "invalid_priority" });
            }

            priority = parsed;
        }

        var principal = await this.GetBanafshehPrincipalAsync();
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);

        var ticket = await _ticketService.CreateTicketAsync(
            userId,
            userId is null ? input.GuestEmail : null,
            input.Subject,
            input.Body,
            priority);

        return Ok(ticket);
    }

    /// <summary>Returns the current patient's tickets (JWT).</summary>
    [HttpGet("tickets/mine")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(IReadOnlyList<TicketDto>), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> MyTickets()
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        return Ok(await _ticketService.GetTicketsForUserAsync(userId));
    }

    /// <summary>Returns one ticket; the owner or clinic staff only.</summary>
    [HttpGet("tickets/{ticketId}")]
    [ProducesResponseType(typeof(TicketDto), 200)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> GetTicket(string ticketId)
    {
        var ticket = await _ticketService.GetTicketAsync(ticketId);
        if (ticket is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var principal = await this.GetBanafshehPrincipalAsync();
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        var isOwner = !string.IsNullOrEmpty(userId)
            && string.Equals(ticket.UserId, userId, StringComparison.Ordinal);
        var isStaff = await _authorizationService.AuthorizeAsync(principal, Permissions.ManageSupportTickets);

        if (!isOwner && !isStaff)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        return Ok(ticket);
    }

    /// <summary>Returns the messages (with attachments) of one ticket; owner or clinic staff only.</summary>
    [HttpGet("tickets/{ticketId}/messages")]
    [ProducesResponseType(typeof(IReadOnlyList<TicketMessageDto>), 200)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> GetMessages(string ticketId)
    {
        var ticket = await _ticketService.GetTicketAsync(ticketId);
        if (ticket is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var principal = await this.GetBanafshehPrincipalAsync();
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        var isOwner = !string.IsNullOrEmpty(userId)
            && string.Equals(ticket.UserId, userId, StringComparison.Ordinal);
        var isStaff = await _authorizationService.AuthorizeAsync(principal, Permissions.ManageSupportTickets);

        if (!isOwner && !isStaff)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        return Ok(await _ticketService.GetMessagesAsync(ticketId));
    }

    /// <summary>
    /// Adds a reply to a ticket (owner or clinic staff only). Accepts
    /// multipart/form-data with a Body field and up to 5 files of 10MB each.
    /// </summary>
    [HttpPost("tickets/{ticketId}/messages")]
    [ProducesResponseType(typeof(TicketMessageDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> AddMessage(string ticketId, [FromForm] AddTicketMessageInput input)
    {
        var ticket = await _ticketService.GetTicketAsync(ticketId);
        if (ticket is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var principal = await this.GetBanafshehPrincipalAsync();
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        var isOwner = !string.IsNullOrEmpty(userId)
            && string.Equals(ticket.UserId, userId, StringComparison.Ordinal);
        var isStaff = await _authorizationService.AuthorizeAsync(principal, Permissions.ManageSupportTickets);

        if (!isOwner && !isStaff)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        if (input.Files is not null && input.Files.Count > ClinicConstants.Attachments.MaxCountPerMessage)
        {
            return BadRequest(new { error = "too_many_attachments" });
        }

        var attachments = new List<(string FileName, string ContentType, byte[] Content)>();
        if (input.Files is { Count: > 0 })
        {
            foreach (var file in input.Files)
            {
                if (file is null || file.Length <= 0)
                {
                    continue;
                }

                if (file.Length > ClinicConstants.Attachments.MaxSizeBytes)
                {
                    return BadRequest(new { error = "attachment_too_large" });
                }

                using var stream = new MemoryStream();
                await file.CopyToAsync(stream);

                attachments.Add((
                    file.FileName ?? "file",
                    string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
                    stream.ToArray()));
            }
        }

        if (string.IsNullOrWhiteSpace(input.Body) && attachments.Count == 0)
        {
            return BadRequest(new { error = "body_required" });
        }

        var authorName = isStaff
            ? "Banafsheh Clinic"
            : string.IsNullOrEmpty(userId) ? "Guest" : userId;

        try
        {
            var message = await _ticketService.AddMessageAsync(
                ticketId,
                userId,
                authorName,
                isStaff,
                input.Body?.Trim() ?? string.Empty,
                attachments);

            return Ok(message);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    /// <summary>Changes the status of a ticket (clinic staff only).</summary>
    [HttpPost("tickets/{ticketId}/status")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> ChangeStatus(string ticketId, [FromBody] ChangeTicketStatusInput input)
    {
        if (!await _authorizationService.AuthorizeAsync(User, Permissions.ManageSupportTickets))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        if (!Enum.TryParse<TicketStatus>(input.Status, ignoreCase: true, out var status)
            || !Enum.IsDefined(status))
        {
            return BadRequest(new { error = "invalid_status" });
        }

        var updated = await _ticketService.ChangeStatusAsync(
            ticketId, status, User.FindFirstValue(ClaimTypes.NameIdentifier));

        return updated ? Ok(new { ok = true }) : NotFound(new { error = "not_found" });
    }

    /// <summary>Paged list of all tickets (clinic staff only).</summary>
    [HttpGet("admin/tickets")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(IReadOnlyList<TicketDto>), 200)]
    [ProducesResponseType(403)]
    public async Task<IActionResult> AdminListTickets(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null)
    {
        if (!await _authorizationService.AuthorizeAsync(User, Permissions.ManageSupportTickets))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        return Ok(await _ticketService.GetAllTicketsAsync(page, pageSize, status));
    }
}

/// <summary>Ticket creation input (guests may provide an email instead of a JWT).</summary>
public record CreateTicketInput(string Subject, string? Body, string? Priority, string? GuestEmail);

/// <summary>Ticket reply input sent as multipart/form-data (Body + up to 5 files, 10MB each).</summary>
public record AddTicketMessageInput(string? Body, IFormFileCollection? Files);

/// <summary>Ticket status change input (clinic staff).</summary>
public record ChangeTicketStatusInput(string Status);
