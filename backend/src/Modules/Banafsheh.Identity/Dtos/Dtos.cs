using Banafsheh.Identity.Models;
using OrchardCore.Users;

namespace Banafsheh.Identity.Dtos;

// ----- Requests -----

public record RegisterRequest(string PhoneNumber, string? Email, string? FullName, string? Password);

public record VerifyRegistrationRequest(string PhoneNumber, string Code);

public record LoginRequest(string Identifier, string? Password, string? OtpCode);

public record RequestOtpRequest(string Identifier, string Purpose);

public record RefreshTokenRequest(string RefreshToken);

public record LogoutRequest(string? RefreshToken);

public record UpdateProfileRequest(string? FullName, string? Email, string? PhoneNumber);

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
