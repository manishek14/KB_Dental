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

    public AuthApiController(IAuthService authService)
    {
        _authService = authService;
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
    [HttpPost("otp")]
    [ProducesResponseType(typeof(OtpIssuedResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> RequestOtp([FromBody] RequestOtpRequest request)
    {
        var (ok, error, response) = await _authService.RequestOtpAsync(request);
        return ok ? Ok(response) : BadRequest(new { error });
    }

    /// <summary>
    /// Alias used by the Next.js frontend: sends a mobile OTP. Purpose
    /// "register" re-issues the registration verification code; anything
    /// else (or empty) sends a passwordless login code.
    /// </summary>
    [HttpPost("otp/send")]
    [ProducesResponseType(typeof(OtpIssuedResponse), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> SendOtp([FromBody] RequestOtpRequest request)
    {
        var purpose = string.IsNullOrWhiteSpace(request.Purpose)
            ? OtpCodeRecord.PurposeLogin
            : request.Purpose.Trim();

        (bool ok, string? error, OtpIssuedResponse? response) = string.Equals(
                purpose, OtpCodeRecord.PurposeRegister, StringComparison.OrdinalIgnoreCase)
            ? await _authService.ResendRegistrationOtpAsync(request.Identifier)
            : await _authService.RequestOtpAsync(request);

        return ok ? Ok(response) : BadRequest(new { error });
    }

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
}
