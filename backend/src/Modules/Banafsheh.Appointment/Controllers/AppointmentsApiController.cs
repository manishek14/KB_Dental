using Banafsheh.Appointment.Security;
using Banafsheh.Appointment.Services;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using System.Globalization;
using System.Security.Claims;

namespace Banafsheh.Appointment.Controllers;

/// <summary>
/// Appointment REST API used by the Next.js frontend: public booking request and
/// slot availability, patient self-service endpoints and staff management endpoints.
/// </summary>
[ApiController]
[IgnoreAntiforgeryToken]
[Route("api/appointments")]
[Produces("application/json")]
public class AppointmentsApiController : ControllerBase
{
    /// <summary>Sanity bounds for the treatment duration on the slots endpoint.</summary>
    private const int MinDurationMinutes = BookingLimits.MinSlotDurationMinutes;
    private const int MaxDurationMinutes = BookingLimits.MaxSlotDurationMinutes;

    private readonly IAppointmentService _appointmentService;
    private readonly IAuthorizationService _authorizationService;

    public AppointmentsApiController(
        IAppointmentService appointmentService,
        IAuthorizationService authorizationService)
    {
        _appointmentService = appointmentService;
        _authorizationService = authorizationService;
    }

    /// <summary>Submits an appointment request (guest or logged-in patient).</summary>
    /// <remarks>Exposed at POST /api/appointments and POST /api/appointments/request.</remarks>
    [HttpPost]
    [HttpPost("request")]
    [ProducesResponseType(typeof(AppointmentDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(409)]
    public async Task<IActionResult> SubmitRequest([FromBody] SubmitAppointmentInput input)
    {
        var currentUserId = await this.GetBanafshehUserIdAsync();
        var result = await _appointmentService.SubmitAsync(input, currentUserId);

        if (!result.Ok)
        {
            return result.Error == "slot_unavailable"
                ? Conflict(new { error = result.Error })
                : BadRequest(new { error = result.Error });
        }

        return Ok(result.Appointment);
    }

    /// <summary>Returns the bookable slots of a doctor on a clinic local date (yyyy-MM-dd).</summary>
    [HttpGet("slots")]
    [ProducesResponseType(typeof(IReadOnlyList<TimeSlotDto>), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> Slots(
        [FromQuery] string? doctorUserId,
        [FromQuery] string? date,
        [FromQuery] int durationMinutes = 30)
    {
        if (string.IsNullOrWhiteSpace(doctorUserId))
        {
            return BadRequest(new { error = "doctor_required" });
        }

        if (!DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var dateLocal))
        {
            return BadRequest(new { error = "invalid_date" });
        }

        if (durationMinutes <= 0)
        {
            durationMinutes = 30;
        }

        // Clamp to sane bounds so absurd values cannot pressure the backend.
        durationMinutes = Math.Clamp(durationMinutes, MinDurationMinutes, MaxDurationMinutes);

        var slots = await _appointmentService.GetAvailableSlotsAsync(doctorUserId, dateLocal, durationMinutes);
        return Ok(slots);
    }

    /// <summary>Returns the current patient's appointments, newest first.</summary>
    [HttpGet("mine")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Mine([FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        var (items, total) = await _appointmentService.GetMyAppointmentsAsync(userId, page, pageSize);
        return Ok(new { items, total });
    }

    /// <summary>Returns one appointment; the owner or clinic staff only.</summary>
    [HttpGet("{appointmentId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(AppointmentDto), 200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Get([FromRoute] string appointmentId)
    {
        var appointment = await _appointmentService.GetAsync(appointmentId);
        if (appointment is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var isStaff = (await _authorizationService
            .AuthorizeAsync(User, Permissions.ManageAppointments));
        if (!isStaff && appointment.PatientUserId != await this.GetBanafshehUserIdAsync())
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        return Ok(appointment);
    }

    /// <summary>
    /// Cancels an appointment. Patients may cancel up to 60 minutes before the start
    /// time (15% penalty within 24 hours); staff may cancel at any time.
    /// </summary>
    [HttpPost("{appointmentId}/cancel")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(AppointmentDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Cancel(
        [FromRoute] string appointmentId,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] CancelAppointmentRequest? request)
    {
        var userId = await this.GetBanafshehUserIdAsync();
        var isStaff = (await _authorizationService
            .AuthorizeAsync(User, Permissions.ManageAppointments));

        var result = await _appointmentService.CancelAsync(appointmentId, userId, isStaff, request?.Note);

        if (!result.Ok)
        {
            return result.Error switch
            {
                "not_found" => NotFound(new { error = result.Error }),
                "forbidden" => StatusCode(StatusCodes.Status403Forbidden, new { error = result.Error }),
                _ => BadRequest(new { error = result.Error }),
            };
        }

        return Ok(result.Appointment);
    }

    /// <summary>Lists all appointments with optional filters (staff only).</summary>
    [HttpGet("all")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    public async Task<IActionResult> All(
        [FromQuery] string? status,
        [FromQuery] string? doctorUserId,
        [FromQuery] DateTime? dateFromUtc,
        [FromQuery] DateTime? dateToUtc,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (!(await _authorizationService
                .AuthorizeAsync(User, Permissions.ManageAppointments)))
        {
            return Forbid();
        }

        var (items, total) = await _appointmentService
            .GetAllAsync(status, doctorUserId, dateFromUtc, dateToUtc, page, pageSize);
        return Ok(new { items, total });
    }

    /// <summary>Changes the status of an appointment (staff only).</summary>
    [HttpPost("{appointmentId}/status")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(AppointmentDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> ChangeStatus(
        [FromRoute] string appointmentId,
        [FromBody] ChangeStatusInput input)
    {
        if (!(await _authorizationService
                .AuthorizeAsync(User, Permissions.ManageAppointments)))
        {
            return Forbid();
        }

        if (string.IsNullOrWhiteSpace(input?.Status) ||
            Array.IndexOf(ClinicConstants.AppointmentStatuses.All, input.Status) < 0)
        {
            return BadRequest(new { error = "invalid_status" });
        }

        var userId = await this.GetBanafshehUserIdAsync();
        if (!await _appointmentService.ChangeStatusAsync(appointmentId, input.Status, userId, input.Note))
        {
            return NotFound(new { error = "not_found" });
        }

        var appointment = await _appointmentService.GetAsync(appointmentId);
        return Ok(appointment);
    }
}
