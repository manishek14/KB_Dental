using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Banafsheh.Shared;

/// <summary>
/// Resolves the current Banafsheh user id from the Banafsheh JWT bearer token.
/// Orchard's authentication pipeline authenticates its default (cookie) scheme
/// for the whole request, so endpoints WITHOUT [Authorize(JwtScheme)] must
/// authenticate the JWT scheme explicitly — that is what this helper does.
/// When no valid JWT is present it falls back to the ambient principal.
/// </summary>
public static class BanafshehPrincipalExtensions
{
    /// <summary>
    /// Returns the ClaimsPrincipal authenticated with the Banafsheh JWT scheme,
    /// falling back to the ambient principal when no valid JWT is present.
    /// </summary>
    public static async Task<ClaimsPrincipal> GetBanafshehPrincipalAsync(this ControllerBase controller)
    {
        AuthenticateResult? result = null;
        try
        {
            result = await controller.HttpContext.AuthenticateAsync(BanafshehAuthConstants.JwtScheme);
        }
        catch
        {
            // JWT scheme not available — fall back to the ambient principal.
        }

        return result?.Succeeded == true && result.Principal is not null
            ? result.Principal
            : controller.User;
    }

    public static async Task<string?> GetBanafshehUserIdAsync(this ControllerBase controller)
    {
        var principal = await controller.GetBanafshehPrincipalAsync();
        return principal?.FindFirstValue(ClaimTypes.NameIdentifier);
    }
}
