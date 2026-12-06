using Banafsheh.Identity.Indexes;
using Banafsheh.Identity.Models;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using OrchardCore.Modules;
using OrchardCore.Users;
using YesSql;

namespace Banafsheh.Identity.Services;

/// <summary>
/// Seeds the demo patient account used for end-to-end testing of the booking
/// and patient-panel flows. Idempotent: runs on every shell activation and
/// returns immediately when the account already exists.
///
///   mobile  : 09123456789   (login identifier, e.g. in the OTP flow)
///   email   : patient.demo@banafshehdentalclinic.ir
///   password: from configuration (Banafsheh:Seeding:DemoPatientPassword /
///             env Banafsheh__Seeding__DemoPatientPassword). Never hard-coded
///             — when unset a random password is generated (not logged).
/// </summary>
public class IdentitySeeder : IModularTenantEvents
{
    public const string DemoUserName = "patient.demo";
    public const string DemoEmail = "patient.demo@banafshehdentalclinic.ir";
    public const string DemoPhone = "09123456789";

    private readonly string _demoPassword;
    private readonly bool _demoSeedingEnabled;

    private readonly UserManager<IUser> _userManager;
    private readonly ISession _session;
    private readonly ILogger<IdentitySeeder> _logger;

    public IdentitySeeder(
        UserManager<IUser> userManager,
        ISession session,
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        Microsoft.Extensions.Hosting.IHostEnvironment environment,
        ILogger<IdentitySeeder> logger)
    {
        _userManager = userManager;
        _session = session;
        _logger = logger;

        // SECURITY: the previous hard-coded demo password was leaked in a
        // public repository and had to be rotated. Passwords now come from
        // configuration only; a random value is generated when unset.
        var configured = configuration["Banafsheh:Seeding:DemoPatientPassword"];
        _demoPassword = string.IsNullOrWhiteSpace(configured)
            // Random fallback must satisfy Orchard's default Identity password
            // policy (digit + non-alphanumeric required): pure-hex values fail.
            ? Banafsheh.Shared.SeededPassword.Generate()
            : configured;

        // Demo patient data must never reach production: enabled only in
        // Development unless Banafsheh__Seeding__DemoData=true overrides it.
        _demoSeedingEnabled = Banafsheh.Shared.DemoSeedGuard.IsEnabled(configuration, environment);
    }

    public Task ActivatingAsync() => Task.CompletedTask;

    public Task TerminatingAsync() => Task.CompletedTask;

    public Task TerminatedAsync() => Task.CompletedTask;

    public Task RemovingAsync(OrchardCore.Environment.Shell.Removing.ShellRemovingContext context) => Task.CompletedTask;

    public async Task ActivatedAsync()
    {
        try
        {
            if (!_demoSeedingEnabled)
            {
                _logger.LogInformation("Demo patient seeding disabled (environment or Banafsheh__Seeding__DemoData=false).");
                return;
            }

            var user = await _userManager.FindByNameAsync(DemoUserName);

            if (user is null)
            {
                user = new OrchardCore.Users.Models.User
                {
                    UserName = DemoUserName,
                    Email = DemoEmail,
                    EmailConfirmed = true,
                };

                var result = await _userManager.CreateAsync(user, _demoPassword);
                if (!result.Succeeded)
                {
                    _logger.LogWarning(
                        "Could not seed the demo patient account {UserName}: {Errors}",
                        DemoUserName,
                        string.Join("; ", result.Errors.Select(e => e.Description)));
                    return;
                }
            }

            var userId = (user as OrchardCore.Users.Models.User)?.UserId ?? user.UserName;

            // The recipe creates the Patient role, but activation events may fire
            // before the recipe steps complete on a fresh setup — role assignment
            // is therefore best-effort and retried on the next activation.
            try
            {
                await _userManager.AddToRoleAsync(user, ClinicConstants.Roles.Patient);
            }
            catch (Exception roleEx)
            {
                _logger.LogWarning(roleEx, "Patient role not available yet for the demo account; will retry on next activation.");
            }

            var hasProfile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.UserId == userId).CountAsync() > 0;

            if (!hasProfile)
            {
                await _session.SaveAsync(new PatientProfileRecord
                {
                    UserId = userId,
                    NormalizedPhoneNumber = DemoPhone,
                    PhoneNumber = DemoPhone,
                    FullName = "بیمار نمونه",
                    Email = DemoEmail,
                    IsVerified = true,
                    IsActive = true,
                    CreatedAtUtc = DateTime.UtcNow,
                });
                await _session.SaveChangesAsync();
                _logger.LogInformation("Seeded demo patient account {UserName} ({Phone})", DemoUserName, DemoPhone);
            }
        }
        catch (Exception ex)
        {
            // Seeding must never break shell activation; the next activation retries.
            _logger.LogError(ex, "Banafsheh.Identity demo-patient seeding failed; will retry on next activation.");
        }
    }
}
