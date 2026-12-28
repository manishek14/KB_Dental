using Banafsheh.Identity.Indexes;
using Banafsheh.Identity.Services;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using OrchardCore.Users;
using OrchardCore.Data;
using OrchardCore.Modules;
using OrchardCore.Data.Migration;
using System.Security.Claims;
using System.Text;

namespace Banafsheh.Identity;

/// <summary>
/// Orchard Core module entry point for Banafsheh.Identity: registers the JWT
/// bearer scheme, OTP service, token service, auth service and index providers.
/// </summary>
public class Startup : StartupBase
{

    public override void ConfigureServices(IServiceCollection services)
    {
        services.AddIndexProvider<PatientProfileIndexProvider>();
        services.AddDataMigration<Banafsheh.Identity.Migrations.Migrations>();
        services.AddIndexProvider<RefreshTokenIndexProvider>();
        services.AddIndexProvider<OtpCodeIndexProvider>();

        // SMS/OTP delivery (P1): the sender is environment-aware. A configured
        // Kavenegar provider is used everywhere; Development falls back to
        // LoggingSmsSender (body/OTP never logged); Production WITHOUT a
        // provider fails loudly at send time instead of simulating success.
        services.AddScoped<ISmsSender, SmsSenderSelector>();
        services.AddScoped<IOtpService, OtpService>();
        services.AddScoped<ITokenService, TokenService>();
        services.AddScoped<IAuthService, AuthService>();
        // OTP send rate limiter: process-wide (single documented deployment).
        services.AddSingleton<OtpSendRateLimiter>();

        // Owner round §11 — Diamond.Captcha (NuGet, zero-dependency image
        // captcha): in-memory (IMemoryCache) ref-id -> answer store. The
        // register flow mints + renders through CaptchaApiController and
        // validates the retyped answer server-side BEFORE any account is
        // created; the Next.js proxy is the only public surface.
        //
        // Owner round §3 — EXACTLY FOUR clear characters:
        //   - WordLength = 4 (the minted code is always 4 chars);
        //   - Chars excludes the ambiguous O/0/I/1/l glyphs so the rendered
        //     PNG is readable on mobile at a glance;
        //   - validation compares the retyped answer against the stored
        //     code — anything other than the 4 minted characters fails,
        //     so the 3–8 length loophole is gone end-to-end.
        services.AddCachedCaptcha(options =>
        {
            options.WordLength = 4;
            options.Chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
        });

        // Idempotent demo-patient seeding on shell activation.
        services.AddScoped<OrchardCore.Modules.IModularTenantEvents, IdentitySeeder>();

        // Custom JWT bearer scheme used by all Banafsheh REST APIs.
        services.AddAuthentication()
            .AddJwtBearer(BanafshehAuthConstants.JwtScheme, options => { });

        services.AddSingleton<Microsoft.Extensions.Options.IConfigureOptions<JwtBearerOptions>, ConfigureBanafshehJwtOptions>();
    }
}

/// <summary>
/// Configures JWT validation from the "Banafsheh:Jwt" configuration section.
/// </summary>
public class ConfigureBanafshehJwtOptions : Microsoft.Extensions.Options.IConfigureNamedOptions<JwtBearerOptions>
{
    private readonly IConfiguration _configuration;

    public ConfigureBanafshehJwtOptions(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public void Configure(string? name, JwtBearerOptions options)
    {
        if (!string.Equals(name, BanafshehAuthConstants.JwtScheme, StringComparison.Ordinal))
        {
            return;
        }

        var section = _configuration.GetSection(BanafshehAuthConstants.JwtConfigSection);
        var signingKey = BanafshehJwtOptions.GetSigningKey(_configuration);

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = section["Issuer"] ?? "Banafsheh.Orchard",
            ValidAudience = section["Audience"] ?? "Banafsheh.Client",
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            RequireExpirationTime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            RoleClaimType = ClaimTypes.Role,
            NameClaimType = ClaimTypes.NameIdentifier,
        };

        // -------------------------------------------------------------------
        // JWT principals carry ONLY the token's claims — Orchard's permission
        // system (OrchardCore.Security PermissionHandler + OrchardCore.Roles
        // RolesPermissionsHandler, decompiled 2.1.0) grants an authorization
        // requirement exclusively from "Permission"-type claims on the
        // request principal, and those claims are attached ONLY by
        // RoleClaimsProvider, which runs inside the cookie sign-in claims
        // factory. A raw bearer token therefore authenticated fine but failed
        // EVERY permission check (staff API 302->403) regardless of the
        // account's roles — the root cause of the review-eligibility 502s.
        // Fix: after token validation, resolve the Orchard user and merge in
        // the SAME claims principal the cookie flow would have produced
        // (roles + permission claims + SiteOwner), so authorization behaves
        // identically for bearer and cookie principals. Enrichment failures
        // degrade to the pre-fix behavior (authenticated, unprivileged) —
        // never to an authentication bypass.
        // -------------------------------------------------------------------
        options.Events ??= new JwtBearerEvents();
        options.Events.OnTokenValidated += async context =>
        {
            try
            {
                var principal = context.Principal;
                if (principal?.Identity?.IsAuthenticated != true) return;

                var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
                if (string.IsNullOrWhiteSpace(userId)) return;

                var services = context.HttpContext.RequestServices;
                var userManager = services.GetRequiredService<UserManager<IUser>>();
                var user = await userManager.FindByIdAsync(userId);
                if (user is null) return;

                // A disabled account must not regain permissions through a
                // still-valid token (SignInManager enforces this for cookies).
                if (user is global::OrchardCore.Users.Models.User orchardUser
                    && !orchardUser.IsEnabled) return;

                var claimsFactory = services
                    .GetRequiredService<IUserClaimsPrincipalFactory<IUser>>();
                var enriched = await claimsFactory.CreateAsync(user);
                var identity = enriched.Identities.FirstOrDefault(i => i.IsAuthenticated);
                if (identity is null) return;

                principal.AddIdentity(identity);
            }
            catch (Exception ex)
            {
                // Enrichment is an authorization enabler, not a gate: log and
                // let the request continue with the plain token claims.
                context.HttpContext.RequestServices
                    .GetRequiredService<ILoggerFactory>()
                    .CreateLogger("Banafsheh.JwtClaims")
                    .LogWarning(ex, "JWT claims enrichment failed for one request");
            }
        };
    }

    public void Configure(JwtBearerOptions options) => Configure(BanafshehAuthConstants.JwtScheme, options);
}
