using Banafsheh.Clinic.Services;
using Banafsheh.Clinic.Security;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using OrchardCore.Users;
using YesSql;
using System.Globalization;

namespace Banafsheh.Clinic.Controllers;

/// <summary>
/// Clinic REST API: services, doctors, working hours and time slot availability.
/// Read endpoints are public; management endpoints require JWT + ManageClinic.
/// </summary>
[ApiController]
[IgnoreAntiforgeryToken]
[Route("api/clinic")]
[Produces("application/json")]
public class ClinicApiController : ControllerBase
{
    private readonly IClinicService _clinicService;
    private readonly Banafsheh.Shared.Abstractions.ITimeSlotService _timeSlotService;
    private readonly IAuthorizationService _authorizationService;
    private readonly UserManager<IUser> _userManager;
    private readonly ISession _session;

    public ClinicApiController(
        IClinicService clinicService,
        Banafsheh.Shared.Abstractions.ITimeSlotService timeSlotService,
        IAuthorizationService authorizationService,
        UserManager<IUser> userManager,
        ISession session)
    {
        _clinicService = clinicService;
        _timeSlotService = timeSlotService;
        _authorizationService = authorizationService;
        _userManager = userManager;
        _session = session;
    }

    // ----- Services -----

    [HttpGet("services")]
    public async Task<IActionResult> GetServices() => Ok(await _clinicService.GetServicesAsync());

    /// <summary>
    /// Admin list INCLUDING drafts/unpublished items. Public list stays on
    /// GET api/clinic/services; this endpoint is ManageClinic-guarded and is
    /// the source the Next.js admin panel reads (audit §3).
    /// </summary>
    [HttpGet("admin/services")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> GetServicesAdmin()
    {
        if (!await IsStaffAsync()) return Forbid();
        return Ok(await _clinicService.GetServicesAdminAsync());
    }

    [HttpGet("services/{contentItemId}")]
    public async Task<IActionResult> GetService(string contentItemId)
    {
        var service = await _clinicService.GetServiceAsync(contentItemId);
        return service is null ? NotFound(new { error = "not_found" }) : Ok(service);
    }

    [HttpPost("services")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> CreateService([FromBody] ServiceInput input)
    {
        if (!await IsStaffAsync()) return Forbid();
        if (string.IsNullOrWhiteSpace(input.Title)) return BadRequest(new { error = "title_required" });
        var service = await _clinicService.CreateServiceAsync(input);
        return Ok(service);
    }

    [HttpPut("services/{contentItemId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> UpdateService(string contentItemId, [FromBody] ServiceInput input)
    {
        if (!await IsStaffAsync()) return Forbid();
        var service = await _clinicService.UpdateServiceAsync(contentItemId, input);
        return service is null ? NotFound(new { error = "not_found" }) : Ok(service);
    }

    [HttpDelete("services/{contentItemId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> DeleteService(string contentItemId)
    {
        if (!await IsStaffAsync()) return Forbid();
        return await _clinicService.DeleteServiceAsync(contentItemId)
            ? Ok(new { ok = true })
            : NotFound(new { error = "not_found" });
    }

    // ----- Doctors -----

    [HttpGet("doctors")]
    public async Task<IActionResult> GetDoctors() => Ok(await _clinicService.GetDoctorsAsync());

    /// <summary>
    /// Admin list INCLUDING drafts/unpublished items and the linked-account
    /// state (DoctorUserId) so the panel can display booking eligibility
    /// explicitly (audit §3).
    /// </summary>
    [HttpGet("admin/doctors")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> GetDoctorsAdmin()
    {
        if (!await IsStaffAsync()) return Forbid();
        return Ok(await _clinicService.GetDoctorsAdminAsync());
    }

    [HttpGet("doctors/{contentItemId}")]
    public async Task<IActionResult> GetDoctor(string contentItemId)
    {
        var doctor = await _clinicService.GetDoctorAsync(contentItemId);
        return doctor is null ? NotFound(new { error = "not_found" }) : Ok(doctor);
    }

    [HttpPost("doctors")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> CreateDoctor([FromBody] DoctorInput input)
    {
        if (!await IsStaffAsync()) return Forbid();
        if (string.IsNullOrWhiteSpace(input.FullName)) return BadRequest(new { error = "name_required" });
        if (!await _clinicService.ValidateLinkedUserAsync(input.LinkedUserId))
        {
            return BadRequest(new { error = "linked_user_not_found" });
        }
        var doctor = await _clinicService.CreateDoctorAsync(input);
        return Ok(doctor);
    }

    [HttpPut("doctors/{contentItemId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> UpdateDoctor(string contentItemId, [FromBody] DoctorInput input)
    {
        if (!await IsStaffAsync()) return Forbid();
        if (!await _clinicService.ValidateLinkedUserAsync(input.LinkedUserId))
        {
            return BadRequest(new { error = "linked_user_not_found" });
        }
        var doctor = await _clinicService.UpdateDoctorAsync(contentItemId, input);
        return doctor is null ? NotFound(new { error = "not_found" }) : Ok(doctor);
    }

    [HttpDelete("doctors/{contentItemId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> DeleteDoctor(string contentItemId)
    {
        if (!await IsStaffAsync()) return Forbid();
        return await _clinicService.DeleteDoctorAsync(contentItemId)
            ? Ok(new { ok = true })
            : NotFound(new { error = "not_found" });
    }

    /// <summary>
    /// Orchard accounts that can be linked to a Doctor content item
    /// (ManageClinic-guarded). Feeds the admin doctor form's account picker
    /// so operators select a REAL account instead of typing a raw
    /// LinkedUserId; the migration script also validates its
    /// --doctor-user-map entries against this list.
    /// </summary>
    [HttpGet("admin/users/linkable")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> GetLinkableUsers()
    {
        if (!await IsStaffAsync()) return Forbid();

        // Orchard's user store does not implement IQueryableUserStore, so
        // UserManager.Users throws (NotSupportedException). Query the User
        // documents through YesSql instead (same store the users admin uses).
        const int MaxUsers = 500; // admin panel scale guard
        var orchardUsers = (await _session
            .Query<OrchardCore.Users.Models.User, OrchardCore.Users.Indexes.UserIndex>()
            .ListAsync())
            .Take(MaxUsers)
            .ToList();

        var users = orchardUsers
            .Select(u => new LinkableUserDto(
                u.UserId,
                u.UserName ?? string.Empty,
                u.Email,
                // Owner round §13 — the admin messaging center (ارسال پیام)
                // needs each account's phone for the SMS tab recipient picker.
                u.PhoneNumber))
            .OrderBy(u => u.UserName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Ok(users);
    }

    private sealed record LinkableUserDto(string UserId, string UserName, string? Email, string? PhoneNumber);

    // ----- Working hours -----

    [HttpGet("doctors/{doctorUserId}/working-hours")]
    public async Task<IActionResult> GetWorkingHours(string doctorUserId)
        => Ok(await _clinicService.GetWorkingHoursAsync(doctorUserId));

    [HttpPut("doctors/{doctorUserId}/working-hours")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    public async Task<IActionResult> UpsertWorkingHours(string doctorUserId, [FromBody] WorkingHoursInput input)
    {
        if (!await IsStaffAsync()) return Forbid();

        try
        {
            var hours = await _clinicService.UpsertWorkingHoursAsync(doctorUserId, input.Hours);
            return Ok(hours);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    // ----- Time slots -----

    [HttpGet("doctors/{doctorUserId}/slots")]
    public async Task<IActionResult> GetSlots(
        string doctorUserId, [FromQuery] string? date, [FromQuery] int durationMinutes = 30)
    {
        if (!System.DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var parsed))
        {
            return BadRequest(new { error = "invalid_date" });
        }

        var slots = await _timeSlotService.GetAvailableSlotsAsync(doctorUserId, parsed.Date, durationMinutes);
        return Ok(slots);
    }

    private async Task<bool> IsStaffAsync() =>
        await _authorizationService.AuthorizeAsync(User, Permissions.ManageClinic);
}
