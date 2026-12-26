using Banafsheh.Identity.Dtos;
using Banafsheh.Identity.Models;
using Banafsheh.Identity.Services;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using OrchardCore.Users;
using YesSql;

namespace Banafsheh.Identity.Controllers;

/// <summary>
/// Authentication REST API used by the Next.js frontend:
/// two-step registration with mobile OTP, single-identifier login
/// (email or mobile) with password or OTP, refresh token rotation and logout.
/// </summary>
[ApiController]
    [IgnoreAntiforgeryToken]
[Route("api/auth")]
[Produces("application/json")]
public class AuthApiController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly OtpSendRateLimiter _otpRateLimiter;

    public AuthApiController(IAuthService authService, OtpSendRateLimiter otpRateLimiter)
    {
        _authService = authService;
        _otpRateLimiter = otpRateLimiter;
    }

    /// <summary>Step 1 of registration: create the account and send a mobile OTP.</summary>
    [HttpPost("register")]
    [ProducesResponseType(typeof(RegisterResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request)
    {
        var (ok, error, response) = await _authService.RegisterAsync(request);
        return ok ? Ok(response) : BadRequest(new { error });
    }

    /// <summary>Step 2 of registration: verify the mobile OTP; returns tokens on success.</summary>
    [HttpPost("verify-otp")]
    [ProducesResponseType(typeof(LoginResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> VerifyOtp([FromBody] VerifyRegistrationRequest request)
    {
        var (ok, error, response) = await _authService.VerifyRegistrationAsync(request);
        return ok ? Ok(response) : BadRequest(new { error });
    }

    /// <summary>
    /// Login with a single identifier (email or mobile). Provide either a
    /// password or an OtpCode previously sent by /api/auth/otp.
    /// </summary>
    [HttpPost("login")]
    [ProducesResponseType(typeof(LoginResponse), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        var (ok, error, response) = await _authService.LoginAsync(request);
        if (!ok)
        {
            return StatusCode(error == "invalid_credentials" ? 401 : 400, new { error });
        }

        return Ok(response);
    }

    /// <summary>Sends an OTP for passwordless login (purpose "Login").</summary>
    /// <remarks>
    /// SECURITY: rate limited server-side (the Next.js proxy adds its own
    /// limits, but the Orchard host is reachable directly through the
    /// deployment gateway, so the backend must defend itself). Existence-
    /// revealing errors are normalized to an indistinguishable generic
    /// response so the endpoint cannot enumerate patients.
    /// </remarks>
    [HttpPost("otp")]
    [ProducesResponseType(typeof(OtpIssuedResponse), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(429)]
    public async Task<IActionResult> RequestOtp([FromBody] RequestOtpRequest request)
        => await SendOtpInternal(request);

    /// <summary>
    /// Alias used by the Next.js frontend: sends a mobile OTP. Purpose
    /// "register" re-issues the registration verification code; anything
    /// else (or empty) sends a passwordless login code.
    /// </summary>
    [HttpPost("otp/send")]
    [ProducesResponseType(typeof(OtpIssuedResponse), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(429)]
    public async Task<IActionResult> SendOtp([FromBody] RequestOtpRequest request)
        => await SendOtpInternal(request);

    private async Task<IActionResult> SendOtpInternal(RequestOtpRequest request)
    {
        var purpose = string.IsNullOrWhiteSpace(request.Purpose)
            ? OtpCodeRecord.PurposeLogin
            : request.Purpose.Trim();

        // ----- server-side rate limits (before any account lookup) -----
        _otpRateLimiter.Sweep();

        var phoneKey = Banafsheh.Identity.Services.PhoneNormalizer.Normalize(request.Identifier ?? "");
        if (string.IsNullOrWhiteSpace(phoneKey))
        {
            phoneKey = (request.Identifier ?? "").Trim().ToLowerInvariant();
        }
        var ipKey = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";

        var cooldown = _otpRateLimiter.Check(
            $"otp:cooldown:{purpose}:{phoneKey}", OtpSendRateLimiter.CooldownLimit, OtpSendRateLimiter.CooldownWindow);
        if (!cooldown.Allowed)
        {
            Response.Headers["Retry-After"] = cooldown.RetryAfterSeconds.ToString();
            return StatusCode(429, new { error = "rate_limited" });
        }

        var phoneQuota = _otpRateLimiter.Check(
            $"otp:phone:{purpose}:{phoneKey}", OtpSendRateLimiter.PhoneQuotaLimit, OtpSendRateLimiter.PhoneQuotaWindow);
        if (!phoneQuota.Allowed)
        {
            Response.Headers["Retry-After"] = phoneQuota.RetryAfterSeconds.ToString();
            return StatusCode(429, new { error = "rate_limited" });
        }

        var ipQuota = _otpRateLimiter.Check(
            $"otp:ip:{ipKey}", OtpSendRateLimiter.IpQuotaLimit, OtpSendRateLimiter.IpQuotaWindow);
        if (!ipQuota.Allowed)
        {
            Response.Headers["Retry-After"] = ipQuota.RetryAfterSeconds.ToString();
            return StatusCode(429, new { error = "rate_limited" });
        }

        (bool ok, string? error, OtpIssuedResponse? response) = string.Equals(
                purpose, OtpCodeRecord.PurposeRegister, StringComparison.OrdinalIgnoreCase)
            ? await _authService.ResendRegistrationOtpAsync(request.Identifier ?? "")
            : await _authService.RequestOtpAsync(request);

        if (!ok)
        {
            // Anti-enumeration: existence-revealing failures get the exact
            // generic response shape of a successful send — no SMS is sent,
            // and the caller learns nothing about the account's existence.
            if (IsEnumerationError(error))
            {
                return Ok(GenericOtpIssuedResponse());
            }

            return BadRequest(new { error });
        }

        return Ok(response);
    }

    /// <summary>Existence-revealing OTP-send errors (see AuthService).</summary>
    private static bool IsEnumerationError(string? error) => error is
        "user_not_found" or
        "profile_not_found" or
        "phone_taken" or
        "account_not_verified" or
        "already_verified";

    private static OtpIssuedResponse GenericOtpIssuedResponse() => new(
        "If the number is registered, a code has been sent by SMS.",
        DebugCode: null,
        ExpiresAtUtc: DateTime.UtcNow.AddMinutes(5));

    /// <summary>
    /// Detection step of the login UI: given an email or mobile identifier,
    /// returns which sign-in methods are available (password, OTP + masked mobile).
    /// </summary>
    [HttpPost("identify")]
    [ProducesResponseType(typeof(IdentifyResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> Identify([FromBody] IdentifyRequest request)
    {
        var (ok, error, response) = await _authService.IdentifyAsync(request.Identifier);
        return ok ? Ok(response) : BadRequest(new { error });
    }

    /// <summary>Exchanges a valid refresh token for a new token pair (rotation).</summary>
    [HttpPost("refresh")]
    [ProducesResponseType(typeof(AuthTokens), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Refresh([FromBody] RefreshTokenRequest request)
    {
        var (ok, tokens) = await _authService.RefreshAsync(request.RefreshToken);
        return ok ? Ok(tokens) : Unauthorized(new { error = "invalid_refresh_token" });
    }

    /// <summary>Revokes the given refresh token (logout).</summary>
    [HttpPost("logout")]
    public async Task<IActionResult> Logout([FromBody] LogoutRequest request)
    {
        await _authService.LogoutAsync(request.RefreshToken);
        return Ok(new { ok = true });
    }

    /// <summary>Returns the current user (JWT) with profile and roles.</summary>
    [HttpGet("me")]
    [Microsoft.AspNetCore.Authorization.Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(MeResponse), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Me()
    {
        var response = await _authService.GetMeAsync(User);
        return response is null ? Unauthorized() : Ok(response);
    }

    /// <summary>Updates the current user's profile (JWT).</summary>
    [HttpPut("me")]
    [Microsoft.AspNetCore.Authorization.Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(typeof(MeResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> UpdateMe([FromBody] UpdateProfileRequest request)
    {
        var (ok, error, response) = await _authService.UpdateProfileAsync(User, request);
        return ok ? Ok(response) : BadRequest(new { error });
    }

    /// <summary>
    /// Owner round §2C — change the signed-in account's password (panel
    /// settings). The current password is re-verified server-side; ASP.NET
    /// Identity policy validates the new one; all refresh tokens of the
    /// account are revoked on success (other sessions sign out).
    /// </summary>
    [HttpPost("change-password")]
    [Microsoft.AspNetCore.Authorization.Authorize(AuthenticationSchemes = BanafshehAuthConstants.JwtScheme)]
    [ProducesResponseType(200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var (ok, error) = await _authService.ChangePasswordAsync(User, request);
        return ok ? Ok(new { ok = true }) : BadRequest(new { error });
    }
}
