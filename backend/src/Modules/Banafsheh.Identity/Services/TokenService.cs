using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Banafsheh.Shared;
using OrchardCore.Users;

namespace Banafsheh.Identity.Services;

/// <summary>Issues JWT access tokens and refresh token material.</summary>
public interface ITokenService
{
    Task<(string AccessToken, DateTime ExpiresAtUtc)> CreateAccessTokenAsync(IUser user);

    /// <summary>Creates a new random refresh token (plain value; store the hash).</summary>
    string CreateRefreshToken();

    string HashToken(string token);
}

public class TokenService : ITokenService
{
    private readonly UserManager<IUser> _userManager;
    private readonly IConfiguration _configuration;
    private readonly ILogger<TokenService> _logger;

    public TokenService(
        UserManager<IUser> userManager,
        IConfiguration configuration,
        ILogger<TokenService> logger)
    {
        _userManager = userManager;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<(string AccessToken, DateTime ExpiresAtUtc)> CreateAccessTokenAsync(IUser user)
    {
        var section = _configuration.GetSection(BanafshehAuthConstants.JwtConfigSection);
        var issuer = section["Issuer"] ?? "Banafsheh.Orchard";
        var audience = section["Audience"] ?? "Banafsheh.Client";
        var signingKey = BanafshehJwtOptions.GetSigningKey(_configuration);
        var minutes = section.GetValue("AccessTokenMinutes", 120);

        var expires = DateTime.UtcNow.AddMinutes(minutes);

        var roles = await _userManager.GetRolesAsync(user);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, GetUserId(user)),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
            new(JwtRegisteredClaimNames.Iat, DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64),
            new(ClaimTypes.NameIdentifier, GetUserId(user)),
            new(ClaimTypes.Name, GetUserName(user)),
        };

        var email = GetUserEmail(user);
        if (!string.IsNullOrEmpty(email))
        {
            claims.Add(new Claim(ClaimTypes.Email, email));
        }

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        var identity = new ClaimsIdentity(claims, "BanafshehJwt");

        var token = new JwtSecurityTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Subject = identity,
            Expires = expires,
            Issuer = issuer,
            Audience = audience,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                SecurityAlgorithms.HmacSha256),
        });

        var accessToken = new JwtSecurityTokenHandler().WriteToken(token);
        _logger.LogDebug("Issued access token for {User} with roles {Roles}", GetUserName(user), string.Join(",", roles));

        return (accessToken, expires);
    }

    public string CreateRefreshToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(64);
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    public string HashToken(string token)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(bytes);
    }

    private static string GetUserId(IUser user) =>
        (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName;

    private static string GetUserName(IUser user) => user.UserName;

    private static string? GetUserEmail(IUser user) =>
        (user as OrchardCore.Users.Models.User)?.Email;
}
