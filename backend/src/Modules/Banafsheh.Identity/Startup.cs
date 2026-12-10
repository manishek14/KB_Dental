using Banafsheh.Identity.Indexes;
using Banafsheh.Identity.Services;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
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
    }

    public void Configure(JwtBearerOptions options) => Configure(BanafshehAuthConstants.JwtScheme, options);
}
