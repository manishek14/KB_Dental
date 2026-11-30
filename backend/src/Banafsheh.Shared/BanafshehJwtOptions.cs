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

    public static string GetSigningKey(Microsoft.Extensions.Configuration.IConfiguration configuration)
    {
        var key = configuration[BanafshehAuthConstants.JwtConfigSection + ":SigningKey"];
        if (!string.IsNullOrWhiteSpace(key))
        {
            return key;
        }

        return DefaultDevSigningKey;
    }
}
