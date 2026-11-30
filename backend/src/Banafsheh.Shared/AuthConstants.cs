namespace Banafsheh.Shared;

/// <summary>
/// Authentication constants shared between the Orchard backend and the Next.js frontend.
/// </summary>
public static class BanafshehAuthConstants
{
    /// <summary>Custom JWT bearer authentication scheme registered by Banafsheh.Identity.</summary>
    public const string JwtScheme = "BanafshehJwt";

    /// <summary>Configuration section holding the JWT settings.</summary>
    public const string JwtConfigSection = "Banafsheh:Jwt";
}
