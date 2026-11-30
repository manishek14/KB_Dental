using Banafsheh.Appointment.Services;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace Banafsheh.Appointment.Controllers;

/// <summary>
/// Patient panel REST API (JWT protected).
/// </summary>
[ApiController]
    [IgnoreAntiforgeryToken]
[Route("api/patient")]
[Produces("application/json")]
public class PatientPanelController : ControllerBase
{
    private readonly IPatientDashboardService _dashboardService;

    public PatientPanelController(IPatientDashboardService dashboardService)
    {
        _dashboardService = dashboardService;
    }

    /// <summary>
    /// Aggregated dashboard for the logged-in patient: upcoming and past
    /// appointments, unpaid invoices, open tickets and unread notifications.
    /// </summary>
    [HttpGet("dashboard")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(PatientDashboardDto), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Dashboard()
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        var dashboard = await _dashboardService.GetDashboardAsync(userId);
        return Ok(dashboard);
    }
}
