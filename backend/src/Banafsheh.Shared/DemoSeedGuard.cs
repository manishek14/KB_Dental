using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace Banafsheh.Shared;

/// <summary>
/// Gate for demo/test seed data (demo patient account, demo appointments).
///
/// WHY: fresh production setups must not contain fictional accounts or
/// bookings. Demo seeding therefore runs ONLY in Development by default and
/// can be forced on/off with the environment variable
/// Banafsheh__Seeding__DemoData (= true | false), which takes precedence over
/// the environment check in every environment.
/// </summary>
public static class DemoSeedGuard
{
    public const string ConfigKey = "Banafsheh:Seeding:DemoData";

    public static bool IsEnabled(IConfiguration configuration, IHostEnvironment environment)
    {
        var configured = configuration[ConfigKey];
        if (!string.IsNullOrWhiteSpace(configured)
            && bool.TryParse(configured.Trim(), out var explicitValue))
        {
            return explicitValue;
        }

        return environment.IsDevelopment();
    }
}
