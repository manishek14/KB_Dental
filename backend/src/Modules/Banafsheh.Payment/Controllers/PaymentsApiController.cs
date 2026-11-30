using System.Security.Claims;
using Banafsheh.Payment.Security;
using Banafsheh.Payment.Services;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Banafsheh.Payment.Controllers;

/// <summary>
/// Invoice/payment REST API used by the Next.js frontend. Patient endpoints are
/// JWT protected; admin endpoints require the ManageBanafshehPayments permission.
/// The pay endpoint is the mock payment gateway — a real gateway integration
/// will replace it.
/// </summary>
[ApiController]
    [IgnoreAntiforgeryToken]
[Route("api/payments")]
[Produces("application/json")]
public class PaymentsApiController : ControllerBase
{
    private static readonly string[] PayableStatuses =
    [
        nameof(InvoiceStatus.Unpaid),
        nameof(InvoiceStatus.Pending),
    ];

    private readonly IPaymentService _paymentService;
    private readonly PaymentOperations _operations;
    private readonly IAuthorizationService _authorizationService;

    public PaymentsApiController(
        IPaymentService paymentService,
        PaymentOperations operations,
        IAuthorizationService authorizationService)
    {
        _paymentService = paymentService;
        _operations = operations;
        _authorizationService = authorizationService;
    }

    /// <summary>Returns the current user's invoices (JWT).</summary>
    [HttpGet("invoices")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(IReadOnlyList<InvoiceDto>), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> GetMyInvoices()
    {
        var userId = await this.GetBanafshehUserIdAsync();
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        var invoices = await _paymentService.GetInvoicesForUserAsync(userId);
        return Ok(invoices);
    }

    /// <summary>Returns a single invoice; visible to its owner or to clinic staff.</summary>
    [HttpGet("invoices/{invoiceId}")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(InvoiceDto), 200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> GetInvoice(string invoiceId)
    {
        var invoice = await _operations.GetInvoiceAsync(invoiceId);
        if (invoice is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var userId = await this.GetBanafshehUserIdAsync();
        if (!string.Equals(invoice.UserId, userId, StringComparison.Ordinal)
            && !await _authorizationService.AuthorizeAsync(User, Permissions.ManageBanafshehPayments))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        return Ok(invoice);
    }

    /// <summary>
    /// Mock payment gateway: marks an unpaid/pending invoice as paid and records
    /// the payment. Invoice owner or clinic staff only.
    /// </summary>
    [HttpPost("invoices/{invoiceId}/pay")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(InvoiceDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> PayInvoice(string invoiceId, [FromBody] PayInvoiceInput input)
    {
        if (input.Amount <= 0)
        {
            return BadRequest(new { error = "invalid_amount" });
        }

        var invoice = await _operations.GetInvoiceAsync(invoiceId);
        if (invoice is null)
        {
            return NotFound(new { error = "not_found" });
        }

        var userId = await this.GetBanafshehUserIdAsync();
        if (!string.Equals(invoice.UserId, userId, StringComparison.Ordinal)
            && !await _authorizationService.AuthorizeAsync(User, Permissions.ManageBanafshehPayments))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        if (Array.IndexOf(PayableStatuses, invoice.Status) < 0)
        {
            return BadRequest(new { error = "invalid_status" });
        }

        var method = string.IsNullOrWhiteSpace(input.Method) ? PaymentService.MethodMock : input.Method.Trim();
        var updated = await _operations.MarkPaidAsync(invoiceId, input.Amount, method, input.Reference);

        return updated is null ? NotFound(new { error = "not_found" }) : Ok(updated);
    }

    /// <summary>Paged list of all invoices (clinic staff only).</summary>
    [HttpGet("admin/invoices")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(IReadOnlyList<InvoiceDto>), 200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    public async Task<IActionResult> AdminListInvoices(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null)
    {
        if (!await _authorizationService.AuthorizeAsync(User, Permissions.ManageBanafshehPayments))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        var invoices = await _paymentService.GetAllInvoicesAsync(page, pageSize, status);
        return Ok(invoices);
    }

    /// <summary>Creates a manual invoice without an appointment (clinic staff only).</summary>
    [HttpPost("admin/invoices")]
    [Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(InvoiceDto), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    [ProducesResponseType(403)]
    public async Task<IActionResult> AdminCreateInvoice([FromBody] CreateInvoiceInput input)
    {
        if (!await _authorizationService.AuthorizeAsync(User, Permissions.ManageBanafshehPayments))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden" });
        }

        if (string.IsNullOrWhiteSpace(input.PatientName))
        {
            return BadRequest(new { error = "patient_name_required" });
        }

        if (string.IsNullOrWhiteSpace(input.PatientPhone))
        {
            return BadRequest(new { error = "patient_phone_required" });
        }

        if (input.Amount <= 0)
        {
            return BadRequest(new { error = "invalid_amount" });
        }

        var invoice = await _operations.CreateManualInvoiceAsync(
            input.UserId, input.PatientName, input.PatientPhone, input.Amount, input.Description);

        return Ok(invoice);
    }
}

/// <summary>Mock gateway payment input.</summary>
public record PayInvoiceInput(decimal Amount, string? Method, string? Reference);

/// <summary>Manual invoice creation input (staff).</summary>
public record CreateInvoiceInput(string? UserId, string PatientName, string PatientPhone, decimal Amount, string? Description);
