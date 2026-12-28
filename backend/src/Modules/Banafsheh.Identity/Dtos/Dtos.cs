using Banafsheh.Identity.Models;
using OrchardCore.Users;

namespace Banafsheh.Identity.Dtos;

// ----- Requests -----

public record RegisterRequest(string PhoneNumber, string? Email, string? FullName, string? Password);

public record VerifyRegistrationRequest(string PhoneNumber, string Code);

public record LoginRequest(string Identifier, string? Password, string? OtpCode);

public record RequestOtpRequest(string Identifier, string? Purpose);

public record IdentifyRequest(string Identifier);

public record RefreshTokenRequest(string RefreshToken);

public record LogoutRequest(string? RefreshToken);

public record UpdateProfileRequest(string? FullName, string? Email, string? PhoneNumber);

/// <summary>Owner round §2C — change-password for authenticated accounts (panel settings).</summary>
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

// ----- Captcha (owner round §11 — Diamond.Captcha image captcha) -----

/// <summary>A freshly minted challenge: one-time ref id + inline base64 PNG.
/// Owner round §3: the challenge CODE LENGTH is surfaced as metadata so the
/// frontend contract ("exactly 4 characters") is checkable — the code itself
/// never leaves the backend IMemoryCache.</summary>
public record CaptchaChallengeResponse(string RefId, string Image, int CodeLength);

/// <summary>The register submit's retyped answer, validated server-side.</summary>
public record CaptchaValidateRequest(string RefId, string Answer);

/// <summary>Validation verdict (consumed on success — one challenge, one attempt).</summary>
public record CaptchaValidateResponse(bool Ok);

// ----- Responses -----

public record AuthTokens(
    string AccessToken,
    string RefreshToken,
    DateTime AccessTokenExpiresAtUtc);

public record OtpIssuedResponse(string Message, string? DebugCode, DateTime ExpiresAtUtc);

public record MeResponse(
    string UserId,
    string UserName,
    string? Email,
    string? PhoneNumber,
    string FullName,
    bool IsVerified,
    string[] Roles);

public record RegisterResponse(string UserId, string PhoneNumber, string Message, string? DebugCode, DateTime OtpExpiresAtUtc);

public record LoginResponse(string UserId, AuthTokens Tokens, MeResponse User);

/// <summary>
/// Response of POST /api/auth/identify: tells the login UI which flow to offer
/// (password, OTP to the masked mobile) without leaking whether an account exists.
/// </summary>
public record IdentifyResponse(
    bool Found,
    string Kind,
    bool HasPassword,
    string? MaskedPhone,
    bool IsVerified);

// ----- DTO mapping -----

public static class MeResponseFactory
{
    public static MeResponse FromProfile(IUser user, string[] roles, PatientProfileRecord? profile)
    {
        var orchardUser = user as OrchardCore.Users.Models.User;
        return new MeResponse(
            UserId: orchardUser?.UserId ?? user.UserName,
            UserName: user.UserName,
            Email: orchardUser?.Email,
            PhoneNumber: profile?.NormalizedPhoneNumber,
            FullName: profile?.FullName ?? user.UserName,
            IsVerified: profile?.IsVerified ?? false,
            Roles: roles);
    }
}
