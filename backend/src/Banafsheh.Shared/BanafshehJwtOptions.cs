namespace Banafsheh.Shared;

/// <summary>
/// JWT settings accessor shared by the backend and (constants only) the frontend proxy.
/// The signing key is NOT stored in the repository configuration: development uses
/// a documented default key, production MUST override it via the environment
/// variable Banafsheh__Jwt__SigningKey (or configuration Banafsheh:Jwt:SigningKey).
/// </summary>
public static class BanafshehJwtOptions
{
    public const string DefaultDevSigningKey =
        "dev-only-banafsheh-signing-key-0123456789abcdef0123456789abcdef-rotate-me-in-production";

    /// <summary>
    /// Minimum accepted signing key size in bytes. Tokens are signed with
    /// HMAC-SHA256 (see TokenService), which requires at least a 256-bit key;
    /// 64 random bytes are recommended.
    /// </summary>
    public const int MinimumSigningKeyBytes = 32;

    public static string GetSigningKey(Microsoft.Extensions.Configuration.IConfiguration configuration)
    {
        var key = configuration[BanafshehAuthConstants.JwtConfigSection + ":SigningKey"];

        if (string.IsNullOrWhiteSpace(key))
        {
            // Fail-safe: the dev key is public (documented in this repository), so a
            // production deployment missing the mandatory variable must refuse to
            // sign/validate JWTs rather than silently accept forgeable tokens.
            if (IsProduction)
            {
                throw new InvalidOperationException(
                    "Banafsheh__Jwt__SigningKey is not configured. Production refuses the "
                    + "public development signing key — set the environment variable "
                    + "(Banafsheh__Jwt__SigningKey) to a long random secret and restart.");
            }

            key = DefaultDevSigningKey;
        }

        // Configuration validation: a key shorter than the HMAC-SHA256 minimum
        // must never be accepted in any environment.
        var keyBytes = System.Text.Encoding.UTF8.GetByteCount(key);
        if (keyBytes < MinimumSigningKeyBytes)
        {
            throw new InvalidOperationException(
                $"The JWT signing key is too short ({keyBytes} bytes; minimum {MinimumSigningKeyBytes} "
                + "for HMAC-SHA256). Set Banafsheh__Jwt__SigningKey to at least 64 random bytes, "
                + "e.g. `openssl rand -hex 64`.");
        }

        return key;
    }

    /// <summary>
    /// True when the backend runs in a production environment. Mirrors ASP.NET
    /// Core's default: an unset environment name means Production.
    /// </summary>
    private static bool IsProduction
    {
        get
        {
            var env = System.Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT")
                      ?? System.Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT");
            return string.IsNullOrWhiteSpace(env) || env.Equals("Production", StringComparison.OrdinalIgnoreCase);
        }
    }
}
