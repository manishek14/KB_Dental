using Banafsheh.Identity.Dtos;
using Banafsheh.Identity.Indexes;
using Banafsheh.Identity.Models;
using Banafsheh.Identity.Services;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using OrchardCore.Users;
using YesSql;

namespace Banafsheh.Identity.Services;

/// <summary>Implements the full authentication flows of the clinic.</summary>
public interface IAuthService
{
    Task<(bool Ok, string? Error, RegisterResponse? Response)> RegisterAsync(RegisterRequest request);

    Task<(bool Ok, string? Error, LoginResponse? Response)> VerifyRegistrationAsync(VerifyRegistrationRequest request);

    Task<(bool Ok, string? Error, LoginResponse? Response)> LoginAsync(LoginRequest request);

    Task<(bool Ok, string? Error, OtpIssuedResponse? Response)> RequestOtpAsync(RequestOtpRequest request);

    /// <summary>Resends the registration verification OTP (unverified accounts).</summary>
    Task<(bool Ok, string? Error, OtpIssuedResponse? Response)> ResendRegistrationOtpAsync(string identifier);

    /// <summary>Detects the login flow for an identifier (email or mobile).</summary>
    Task<(bool Ok, string? Error, IdentifyResponse? Response)> IdentifyAsync(string identifier);

    Task<(bool Ok, AuthTokens? Tokens)> RefreshAsync(string refreshToken);

    Task LogoutAsync(string? refreshToken);

    Task<MeResponse?> GetMeAsync(System.Security.Claims.ClaimsPrincipal principal);

    Task<(bool Ok, string? Error, MeResponse? Response)> UpdateProfileAsync(
        System.Security.Claims.ClaimsPrincipal principal, UpdateProfileRequest request);

    /// <summary>Owner round §2C — change the signed-in account's password
    /// (panel settings flow). Verifies the current password, then applies the
    /// ASP.NET Identity password policy on the new one. Server-side password
    /// changes are real, so accounts never stay on a static seeded password.</summary>
    Task<(bool Ok, string? Error)> ChangePasswordAsync(
        System.Security.Claims.ClaimsPrincipal principal, ChangePasswordRequest request);

}

public class AuthService : IAuthService
{
    /// <summary>ASP.NET Identity password-policy error codes (weak password).</summary>
    private static readonly HashSet<string> PasswordErrorCodes = new(StringComparer.Ordinal)
    {
        "PasswordTooShort",
        "PasswordRequiresNonAlphanumeric",
        "PasswordRequiresDigit",
        "PasswordRequiresLower",
        "PasswordRequiresUpper",
        "PasswordRequiresUniqueChars",
    };

    private readonly UserManager<IUser> _userManager;
    private readonly ISession _session;
    private readonly IOtpService _otpService;
    private readonly ITokenService _tokenService;
    private readonly INotificationService _notificationService;
    private readonly Microsoft.AspNetCore.Hosting.IWebHostEnvironment _environment;
    private readonly Microsoft.Extensions.Configuration.IConfiguration _configuration;
    private readonly ILogger<AuthService> _logger;

    public AuthService(
        UserManager<IUser> userManager,
        ISession session,
        IOtpService otpService,
        ITokenService tokenService,
        INotificationService notificationService,
        Microsoft.AspNetCore.Hosting.IWebHostEnvironment environment,
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        ILogger<AuthService> logger)
    {
        _userManager = userManager;
        _session = session;
        _otpService = otpService;
        _tokenService = tokenService;
        _notificationService = notificationService;
        _environment = environment;
        _configuration = configuration;
        _logger = logger;
    }

    // ----- Registration (two steps) -----

    public async Task<(bool Ok, string? Error, RegisterResponse? Response)> RegisterAsync(RegisterRequest request)
    {
        var phone = PhoneNormalizer.Normalize(request.PhoneNumber);
        if (!PhoneNormalizer.IsValidMobile(phone))
        {
            return (false, "invalid_phone", null);
        }

        var email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        if (email is not null && !PhoneNormalizer.IsEmail(email))
        {
            return (false, "invalid_email", null);
        }

        if (await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).CountAsync() > 0)
        {
            return (false, "phone_taken", null);
        }

        if (await _userManager.FindByNameAsync(phone) is not null)
        {
            return (false, "phone_taken", null);
        }

        if (email is not null && await _userManager.FindByEmailAsync(email) is not null)
        {
            return (false, "email_taken", null);
        }

        var user = new OrchardCore.Users.Models.User
        {
            UserName = phone,
            // Orchard's user validator rejects an empty email; phone-only accounts
            // get a syntactically valid placeholder that is replaced once the
            // patient provides a real address via PUT /api/auth/me.
            Email = email ?? $"{phone}@phone.banafshehdentalclinic.ir",
            EmailConfirmed = email is not null,
        };

        IdentityResult result;
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            result = await _userManager.CreateAsync(user, request.Password);
        }
        else
        {
            // Password is optional: the account is usable via OTP login right away.
            var randomPassword = Guid.NewGuid().ToString("N") + "!Aa1";
            result = await _userManager.CreateAsync(user, randomPassword);
        }

        if (!result.Succeeded)
        {
            var description = string.Join("; ", result.Errors.Select(e => e.Description));
            _logger.LogWarning("User creation failed for {Phone}: {Error}", phone, description);

            // Distinguish the password-policy failures (the patient must see a
            // concise "weak password" alert) from other identity errors.
            var isWeakPassword = result.Errors.Any(e =>
                !string.IsNullOrEmpty(e.Code) && PasswordErrorCodes.Contains(e.Code));
            return (false, isWeakPassword ? "weak_password" : "identity_error", null);
        }

        await _userManager.AddToRoleAsync(user, ClinicConstants.Roles.Patient);

        var userId = (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName;

        var profile = new PatientProfileRecord
        {
            UserId = userId,
            NormalizedPhoneNumber = phone,
            PhoneNumber = request.PhoneNumber?.Trim() ?? phone,
            FullName = string.IsNullOrWhiteSpace(request.FullName) ? user.UserName : request.FullName.Trim(),
            Email = email,
            IsVerified = false,
            IsActive = true,
            CreatedAtUtc = DateTime.UtcNow,
        };
        await _session.SaveAsync(profile);
        await _session.SaveChangesAsync();

        try
        {
            var otp = await _otpService.IssueAsync(phone, OtpCodeRecord.PurposeRegister);

            return (true, null, new RegisterResponse(
                UserId: userId,
                PhoneNumber: phone,
                Message: "Registered. A verification code was sent by SMS; verify to activate the account.",
                DebugCode: otp.DebugCode,
                OtpExpiresAtUtc: otp.ExpiresAtUtc));
        }
        catch (SmsSendException smsEx)
        {
            // OTP delivery failed AFTER account creation. Roll back the
            // half-created account so the patient can retry the same number
            // cleanly, and return the classified SMS error (e.g.
            // sms_api_key_invalid -> "خطا: api-key معتبر نمی‌باشد").
            _logger.LogError(
                "Register OTP delivery failed ({Code}) for {Phone}; rolling back the account.",
                smsEx.Code, phone);

            try
            {
                _session.Delete(profile);
                await _session.SaveChangesAsync();
                await _userManager.DeleteAsync(user);
            }
            catch (Exception cleanupEx)
            {
                _logger.LogError(
                    cleanupEx, "Register rollback failed for {Phone} — the account may remain unverified.", phone);
            }

            return (false, smsEx.Code, null);
        }
    }

    public async Task<(bool Ok, string? Error, LoginResponse? Response)> VerifyRegistrationAsync(
        VerifyRegistrationRequest request)
    {
        var phone = PhoneNormalizer.Normalize(request.PhoneNumber);
        var profile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
            .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();

        if (profile is null)
        {
            return (false, "profile_not_found", null);
        }

        if (profile.IsVerified)
        {
            return (false, "already_verified", null);
        }

        if (!await _otpService.VerifyAsync(phone, OtpCodeRecord.PurposeRegister, request.Code))
        {
            return (false, "invalid_otp", null);
        }

        profile.IsVerified = true;
        profile.UpdatedAtUtc = DateTime.UtcNow;
        await _session.SaveAsync(profile);
        await _session.SaveChangesAsync();

        var user = await _userManager.FindByIdAsync(profile.UserId);
        if (user is null)
        {
            return (false, "user_not_found", null);
        }

        await _notificationService.NotifyUserAsync(
            profile.UserId, NotificationType.System,
            "Welcome to Banafsheh Dental Clinic",
            "Your account is verified. You can now book appointments online.");

        return (true, null, await BuildLoginResponseAsync(user, profile));
    }

    // ----- Login -----

    public async Task<(bool Ok, string? Error, LoginResponse? Response)> LoginAsync(LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Identifier))
        {
            return (false, "identifier_required", null);
        }

        IUser? user;
        PatientProfileRecord? profile;

        if (PhoneNormalizer.IsEmail(request.Identifier))
        {
            user = await _userManager.FindByEmailAsync(request.Identifier.Trim());
            profile = user is null ? null : await FindProfileAsync((user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName);
        }
        else
        {
            // Owner round §2C — staff accounts log in with their USERNAME
            // (bahareh_yalood / banafsheh_yalood): when the identifier is not
            // a valid mobile number, resolve by Orchard username instead of
            // forcing the phone path.
            var phone = PhoneNormalizer.Normalize(request.Identifier);
            var isPhone = PhoneNormalizer.IsValidMobile(phone);
            profile = isPhone
                ? await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                    .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync()
                : null;
            user = profile is not null
                ? await _userManager.FindByIdAsync(profile.UserId)
                : await _userManager.FindByNameAsync(isPhone ? phone : request.Identifier.Trim());
        }

        if (user is null)
        {
            _logger.LogWarning(
                "Login failed for {Identifier}: user not found (profileFound={ProfileFound}).",
                request.Identifier, profile is not null);
            return (false, "invalid_credentials", null);
        }

        if (!string.IsNullOrWhiteSpace(request.OtpCode))
        {
            // Passwordless login with an OTP sent to the mobile number on file.
            var otpPhone = profile?.NormalizedPhoneNumber
                ?? PhoneNormalizer.Normalize(request.Identifier);

            if (!await _otpService.VerifyAsync(otpPhone, OtpCodeRecord.PurposeLogin, request.OtpCode))
            {
                return (false, "invalid_otp", null);
            }
        }
        else if (!string.IsNullOrWhiteSpace(request.Password))
        {
            if (!await _userManager.CheckPasswordAsync(user, request.Password))
            {
                _logger.LogWarning(
                    "Login failed for {Identifier}: password mismatch (user={UserId}, hashLen={HashLen}).",
                    request.Identifier,
                    (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName,
                    (user as OrchardCore.Users.Models.User)?.PasswordHash?.Length ?? 0);
                return (false, "invalid_credentials", null);
            }
        }
        else
        {
            return (false, "password_or_otp_required", null);
        }

        return (true, null, await BuildLoginResponseAsync(user, profile));
    }

    public async Task<(bool Ok, string? Error, OtpIssuedResponse? Response)> RequestOtpAsync(RequestOtpRequest request)
    {
        var identifier = request.Identifier?.Trim();
        if (string.IsNullOrWhiteSpace(identifier))
        {
            return (false, "identifier_required", null);
        }

        PatientProfileRecord? profile;
        if (PhoneNormalizer.IsEmail(identifier))
        {
            var user = await _userManager.FindByEmailAsync(identifier);
            profile = user is null ? null : await FindProfileAsync((user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName);
        }
        else
        {
            var phone = PhoneNormalizer.Normalize(identifier);
            profile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();
        }

        if (profile is null)
        {
            return (false, "user_not_found", null);
        }

        if (!profile.IsVerified)
        {
            return (false, "account_not_verified", null);
        }

        var otp = await _otpService.IssueAsync(profile.NormalizedPhoneNumber, OtpCodeRecord.PurposeLogin);
        return (true, null, new OtpIssuedResponse(
            "A login code was sent by SMS.", otp.DebugCode, otp.ExpiresAtUtc));
    }

    // ----- Refresh / Logout -----

    /// <summary>
    /// Re-issues the registration OTP for an account that has not completed
    /// mobile verification yet (step 2 of the two-step registration).
    /// </summary>
    public async Task<(bool Ok, string? Error, OtpIssuedResponse? Response)> ResendRegistrationOtpAsync(string identifier)
    {
        if (string.IsNullOrWhiteSpace(identifier))
        {
            return (false, "identifier_required", null);
        }

        PatientProfileRecord? profile;
        if (PhoneNormalizer.IsEmail(identifier))
        {
            var user = await _userManager.FindByEmailAsync(identifier);
            profile = user is null ? null : await FindProfileAsync((user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName);
        }
        else
        {
            var phone = PhoneNormalizer.Normalize(identifier);
            profile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();
        }

        if (profile is null)
        {
            return (false, "user_not_found", null);
        }

        if (profile.IsVerified)
        {
            return (false, "already_verified", null);
        }

        var otp = await _otpService.IssueAsync(profile.NormalizedPhoneNumber, OtpCodeRecord.PurposeRegister);
        return (true, null, new OtpIssuedResponse(
            "A new verification code was sent by SMS.", otp.DebugCode, otp.ExpiresAtUtc));
    }

    /// <summary>
    /// Detection step of the login UI: returns the available sign-in methods
    /// (password and/or OTP to the masked mobile) for an identifier.
    /// </summary>
    public async Task<(bool Ok, string? Error, IdentifyResponse? Response)> IdentifyAsync(string identifier)
    {
        if (string.IsNullOrWhiteSpace(identifier))
        {
            return (false, "identifier_required", null);
        }

        IUser? user;
        PatientProfileRecord? profile;
        string kind;

        if (PhoneNormalizer.IsEmail(identifier))
        {
            kind = "Email";
            user = await _userManager.FindByEmailAsync(identifier.Trim());
            profile = user is null ? null : await FindProfileAsync((user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName);
        }
        else
        {
            kind = "Phone";
            var phone = PhoneNormalizer.Normalize(identifier);
            profile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();
            user = profile is not null
                ? await _userManager.FindByIdAsync(profile.UserId)
                : await _userManager.FindByNameAsync(phone);
        }

        if (user is null)
        {
            return (true, null, new IdentifyResponse(
                Found: false, Kind: kind, HasPassword: false, MaskedPhone: null, IsVerified: false));
        }

        var maskedPhone = MaskPhone(profile?.NormalizedPhoneNumber);

        return (true, null, new IdentifyResponse(
            Found: true,
            Kind: kind,
            HasPassword: await _userManager.HasPasswordAsync(user),
            MaskedPhone: maskedPhone,
            IsVerified: profile?.IsVerified ?? false));
    }

    /// <summary>Masks a mobile number as 0912***2233 for safe display.</summary>
    public static string MaskPhone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone) || phone.Length < 8)
        {
            return phone ?? string.Empty;
        }

        return string.Concat(phone.AsSpan(0, 4), "***", phone.AsSpan(phone.Length - 4));
    }

    public async Task<(bool Ok, AuthTokens? Tokens)> RefreshAsync(string refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return (false, null);
        }

        var hash = _tokenService.HashToken(refreshToken);
        var record = await _session.Query<RefreshTokenRecord, RefreshTokenIndex>()
            .Where(x => x.TokenHash == hash).FirstOrDefaultAsync();

        if (record is null || record.RevokedAtUtc is not null || record.ExpiresAtUtc < DateTime.UtcNow)
        {
            return (false, null);
        }

        var user = await _userManager.FindByIdAsync(record.UserId);
        if (user is null)
        {
            return (false, null);
        }

        var (access, expires) = await _tokenService.CreateAccessTokenAsync(user);
        var newRefresh = _tokenService.CreateRefreshToken();

        record.RevokedAtUtc = DateTime.UtcNow;
        record.ReplacedByTokenHash = _tokenService.HashToken(newRefresh);
        await _session.SaveAsync(record);
        await _session.SaveAsync(new RefreshTokenRecord
        {
            UserId = record.UserId,
            TokenHash = _tokenService.HashToken(newRefresh),
            ExpiresAtUtc = DateTime.UtcNow.AddDays(RefreshTokenDays()),
            CreatedAtUtc = DateTime.UtcNow,
        });
        await _session.SaveChangesAsync();

        return (true, new AuthTokens(access, newRefresh, expires));
    }

    public async Task LogoutAsync(string? refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return;
        }

        var hash = _tokenService.HashToken(refreshToken);
        var record = await _session.Query<RefreshTokenRecord, RefreshTokenIndex>()
            .Where(x => x.TokenHash == hash).FirstOrDefaultAsync();

        if (record is not null && record.RevokedAtUtc is null)
        {
            record.RevokedAtUtc = DateTime.UtcNow;
            await _session.SaveAsync(record);
            await _session.SaveChangesAsync();
        }
    }

    // ----- Profile -----

    public async Task<MeResponse?> GetMeAsync(System.Security.Claims.ClaimsPrincipal principal)
    {
        var user = await _userManager.GetUserAsync(principal);
        if (user is null)
        {
            return null;
        }

        var profile = await FindProfileAsync((user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName);
        var roles = (await _userManager.GetRolesAsync(user)).ToArray();
        return MeResponseFactory.FromProfile(user, roles, profile);
    }

    public async Task<(bool Ok, string? Error, MeResponse? Response)> UpdateProfileAsync(
        System.Security.Claims.ClaimsPrincipal principal, UpdateProfileRequest request)
    {
        var user = await _userManager.GetUserAsync(principal);
        if (user is null)
        {
            return (false, "unauthorized", null);
        }

        var userId = (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName;
        var profile = await FindProfileAsync(userId);
        if (profile is null)
        {
            return (false, "profile_not_found", null);
        }

        if (!string.IsNullOrWhiteSpace(request.FullName))
        {
            profile.FullName = request.FullName.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var email = request.Email.Trim();
            if (!PhoneNormalizer.IsEmail(email))
            {
                return (false, "invalid_email", null);
            }

            var existing = await _userManager.FindByEmailAsync(email);
            if (existing is not null && (existing as OrchardCore.Users.Models.User)?.UserId != userId)
            {
                return (false, "email_taken", null);
            }

            await _userManager.SetEmailAsync(user, email);
            profile.Email = email;
        }

        if (!string.IsNullOrWhiteSpace(request.PhoneNumber))
        {
            var phone = PhoneNormalizer.Normalize(request.PhoneNumber);
            if (!PhoneNormalizer.IsValidMobile(phone))
            {
                return (false, "invalid_phone", null);
            }

            var existingProfile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();
            if (existingProfile is not null && existingProfile.Id != profile.Id)
            {
                return (false, "phone_taken", null);
            }

            profile.NormalizedPhoneNumber = phone;
            profile.PhoneNumber = request.PhoneNumber.Trim();
            profile.IsVerified = false; // requires re-verification with the new number
            try
            {
                await _otpService.IssueAsync(phone, OtpCodeRecord.PurposeRegister);
            }
            catch (SmsSendException smsEx)
            {
                // The phone change stays applied (re-verification required);
                // surface the classified SMS error instead of a 500.
                _logger.LogError(
                    "Profile-change OTP delivery failed ({Code}) for {Phone}.", smsEx.Code, phone);
                return (false, smsEx.Code, null);
            }
        }

        profile.UpdatedAtUtc = DateTime.UtcNow;
        await _session.SaveAsync(profile);
        await _session.SaveChangesAsync();

        var roles = (await _userManager.GetRolesAsync(user)).ToArray();
        return (true, null, MeResponseFactory.FromProfile(user, roles, profile));
    }

    public async Task<(bool Ok, string? Error)> ChangePasswordAsync(
        System.Security.Claims.ClaimsPrincipal principal, ChangePasswordRequest request)
    {
        if (string.IsNullOrWhiteSpace(request?.CurrentPassword) ||
            string.IsNullOrWhiteSpace(request?.NewPassword))
        {
            return (false, "invalid_input");
        }

        var user = await _userManager.GetUserAsync(principal);
        if (user is null)
        {
            return (false, "unauthorized");
        }

        var currentOk = await _userManager.CheckPasswordAsync(user, request.CurrentPassword);
        if (!currentOk)
        {
            return (false, "wrong_current_password");
        }

        var result = await _userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            if (result.Errors.Any(e => PasswordErrorCodes.Contains(e.Code)))
            {
                return (false, "weak_password");
            }

            _logger.LogWarning(
                "ChangePassword failed for {User}: {Errors}",
                user.UserName, string.Join("; ", result.Errors.Select(e => e.Description)));
            return (false, "password_change_failed");
        }

        // Invalidate every outstanding refresh token of this account — a
        // password change must end all other sessions everywhere.
        await RevokeAllRefreshTokensAsync(user);

        _logger.LogInformation("Password changed for {User} (other sessions revoked)", user.UserName);
        return (true, null);
    }

    // ----- helpers -----

    private async Task<PatientProfileRecord?> FindProfileAsync(string userId) =>
        await _session.Query<PatientProfileRecord, PatientProfileIndex>()
            .Where(x => x.UserId == userId).FirstOrDefaultAsync();

    private async Task<LoginResponse> BuildLoginResponseAsync(IUser user, PatientProfileRecord? profile)
    {
        var (access, expires) = await _tokenService.CreateAccessTokenAsync(user);
        var refresh = _tokenService.CreateRefreshToken();

        await _session.SaveAsync(new RefreshTokenRecord
        {
            UserId = (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName,
            TokenHash = _tokenService.HashToken(refresh),
            ExpiresAtUtc = DateTime.UtcNow.AddDays(RefreshTokenDays()),
            CreatedAtUtc = DateTime.UtcNow,
        });
        await _session.SaveChangesAsync();

        var roles = (await _userManager.GetRolesAsync(user)).ToArray();

        return new LoginResponse(
            UserId: (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName,
            Tokens: new AuthTokens(access, refresh, expires),
            User: MeResponseFactory.FromProfile(user, roles, profile));
    }

    private int RefreshTokenDays()
    {
        var section = _configuration.GetSection(BanafshehAuthConstants.JwtConfigSection);
        return section.GetValue("RefreshTokenDays", 14);
    }

    /// <summary>Revokes every outstanding refresh token of an account — used
    /// after a password change so other devices/sessions are signed out.</summary>
    private async Task RevokeAllRefreshTokensAsync(IUser user)
    {
        var userId = (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName;
        var records = await _session.Query<RefreshTokenRecord, RefreshTokenIndex>()
            .Where(x => x.UserId == userId).ListAsync();

        var changed = false;
        foreach (var record in records)
        {
            if (record.RevokedAtUtc is null)
            {
                record.RevokedAtUtc = DateTime.UtcNow;
                await _session.SaveAsync(record);
                changed = true;
            }
        }

        if (changed)
        {
            await _session.SaveChangesAsync();
        }
    }
}
