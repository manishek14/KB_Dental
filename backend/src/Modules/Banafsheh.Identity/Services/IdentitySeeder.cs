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
/// Seeds the clinic's service administrator account requested by the owner.
///
///   username: admin
///   email   : admin@example.com
///   mobile  : 09123456789   (phone login resolves through PatientProfileRecord)
///   password: from configuration (Banafsheh:Seeding:AdminPassword /
///             env Banafsheh__Seeding__AdminPassword). In Development the
///             owner-requested default below is used; in production seeding
///             is skipped unless the environment variable is set — a weak
///             credential is never silently provisioned into production.
///
/// The owner explicitly asked for this account to enter BOTH the Orchard
/// admin panel (Administrator role) and the patient/staff panel (Next.js
/// ADMIN_ROLES check). The password intentionally does not satisfy Orchard's
/// patient password policy: it is provisioned by writing the password hash
/// directly (IPasswordHasher) instead of UserManager.CreateAsync(user,
/// password), which would run the policy validators. Login (CheckPassword)
/// performs no policy validation, so the credential works normally.
///
/// Idempotent: runs on every shell activation and converges to the desired
/// state; seeding failures never break shell activation (retried next time).
///
/// NOTE: the previous demo patient seeding (patient.demo / 09123456789) was
/// removed because the owner reassigned that mobile number to the admin
/// account — keeping both would have produced an ambiguous phone-login
/// resolution (two PatientProfileRecords sharing one normalized number).
/// </summary>
public class IdentitySeeder : IModularTenantEvents
{
    public const string AdminUserName = "admin";
    // Owner-requested e2e credential set (fix 7): the seeded administrator
    // carries email test@admin.com (mobile 09123456789 / password 123456789
    // unchanged). Existing deployments converge to this email on the next
    // shell activation via the SetEmailAsync sync below.
    public const string AdminEmail = "test@admin.com";
    public const string AdminPhone = "09123456789";
    public const string AdministratorRole = "Administrator";

    /// <summary>Development-phase fallback (owner-requested credential).
    /// Production must set Banafsheh__Seeding__AdminPassword explicitly.</summary>
    private const string DevelopmentFallbackPassword = "123456789";

    private readonly UserManager<IUser> _userManager;
    private readonly ISession _session;
    private readonly Microsoft.Extensions.Configuration.IConfiguration _configuration;
    private readonly Microsoft.Extensions.Hosting.IHostEnvironment _environment;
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
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
    }

    public Task ActivatingAsync() => Task.CompletedTask;

    public Task TerminatingAsync() => Task.CompletedTask;

    public Task TerminatedAsync() => Task.CompletedTask;

    public Task RemovingAsync(OrchardCore.Environment.Shell.Removing.ShellRemovingContext context) => Task.CompletedTask;

    public async Task ActivatedAsync()
    {
        try
        {
            var configured = _configuration["Banafsheh:Seeding:AdminPassword"];
            var password = !string.IsNullOrWhiteSpace(configured)
                ? configured
                : string.Equals(_environment.EnvironmentName, "Development", StringComparison.OrdinalIgnoreCase)
                    ? DevelopmentFallbackPassword
                    : null;

            if (string.IsNullOrWhiteSpace(password))
            {
                _logger.LogWarning(
                    "Admin seeding skipped: set Banafsheh__Seeding__AdminPassword to provision the admin account in this environment.");
                return;
            }

            var user = await _userManager.FindByNameAsync(AdminUserName);

            if (user is null)
            {
                // Create WITHOUT a password (validators run on username/email
                // only); the hash is provisioned below, bypassing the policy
                // validator by design (see class remarks).
                user = new OrchardCore.Users.Models.User
                {
                    UserName = AdminUserName,
                    Email = AdminEmail,
                    EmailConfirmed = true,
                };

                var create = await _userManager.CreateAsync(user);
                if (!create.Succeeded)
                {
                    _logger.LogWarning(
                        "Could not seed the admin account {UserName}: {Errors}",
                        AdminUserName,
                        string.Join("; ", create.Errors.Select(e => e.Description)));
                    return;
                }
                _logger.LogInformation("Seeded admin account {UserName}", AdminUserName);
            }
            else if (user is OrchardCore.Users.Models.User orchardUser &&
                     !string.Equals(orchardUser.Email, AdminEmail, StringComparison.OrdinalIgnoreCase))
            {
                // Keep the owner-requested email in sync (AutoSetup creates the
                // same username with the setup email address).
                await _userManager.SetEmailAsync(user, AdminEmail);
                orchardUser.EmailConfirmed = true;
                await _userManager.UpdateAsync(orchardUser);
            }

            var orchard = (OrchardCore.Users.Models.User)user;

            // Password: rewrite the hash only when the credential does not
            // verify (keeps activation runs idempotent, no rehash churn).
            if (!await _userManager.CheckPasswordAsync(user, password))
            {
                orchard.PasswordHash = _userManager.PasswordHasher.HashPassword(orchard, password);
                var update = await _userManager.UpdateAsync(orchard);
                if (!update.Succeeded)
                {
                    _logger.LogWarning(
                        "Could not set the admin password for {UserName}: {Errors}",
                        AdminUserName,
                        string.Join("; ", update.Errors.Select(e => e.Description)));
                    return;
                }
            }

            // Administrator: grants the Orchard admin panel and, through the
            // JWT roles, the Next.js admin panel (ADMIN_ROLES check).
            try
            {
                await _userManager.AddToRoleAsync(user, AdministratorRole);
            }
            catch (Exception roleEx)
            {
                // Role may not exist yet on a fresh setup (recipe steps race
                // activation); retried on the next shell activation.
                _logger.LogWarning(roleEx, "Administrator role not available yet for the admin account; will retry on next activation.");
            }

            // STAFF API CONTRACT (2026-12-22): the setup recipe re-creates the
            // "Administrator" role WITHOUT explicit permissions (the Orchard
            // implicit all-permission grant does not apply to a re-created
            // role), so the admin user held a role that authorizes NOTHING at
            // the API layer — every staff JWT call (appointments all/single,
            // support tickets, payment invoices, review eligibility) answered
            // 403 and the Next service account degraded to "unreachable".
            // The recipe's "Admin" role carries the explicit staff grants
            // (ManageAppointments, ManageClinic, ManageSupportTickets,
            // ManageBanafshehPayments) — add it idempotently here.
            try
            {
                await _userManager.AddToRoleAsync(user, ClinicConstants.Roles.Admin);
            }
            catch (Exception roleEx)
            {
                _logger.LogWarning(roleEx, "Admin staff role not available yet for the admin account; will retry on next activation.");
            }

            // The AutoSetup service account (site-admin) drives the content
            // sync (scripts/sync-content-to-orchard.mjs). The setup recipe
            // re-creates the Administrator role WITHOUT explicit permissions,
            // so the sync needs the SuperAdmin role (explicit ManageClinic /
            // ManageUsers grants from the recipe).
            var siteAdmin = await _userManager.FindByNameAsync("site-admin");
            if (siteAdmin is not null)
            {
                try
                {
                    await _userManager.AddToRoleAsync(siteAdmin, ClinicConstants.Roles.SuperAdmin);
                }
                catch (Exception roleEx)
                {
                    _logger.LogWarning(roleEx, "SuperAdmin role not available yet for the site-admin service account; will retry on next activation.");
                }
            }

            // PatientProfileRecord so the mobile identifier resolves at login
            // (LoginAsync looks the phone up through PatientProfileIndex).
            var userId = orchard.UserId ?? orchard.UserName;
            var phone = PhoneNormalizer.Normalize(AdminPhone);

            var existingProfile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();

            if (existingProfile is null)
            {
                await _session.SaveAsync(new PatientProfileRecord
                {
                    UserId = userId,
                    NormalizedPhoneNumber = phone,
                    PhoneNumber = AdminPhone,
                    FullName = "مدیر کلینیک",
                    Email = AdminEmail,
                    IsVerified = true,
                    IsActive = true,
                    CreatedAtUtc = DateTime.UtcNow,
                });
                await _session.SaveChangesAsync();
                _logger.LogInformation("Seeded admin patient profile ({Phone})", AdminPhone);
            }
            else if (!string.Equals(existingProfile.UserId, userId, StringComparison.Ordinal))
            {
                // Another account already owns this mobile number (e.g. a
                // patient who registered before seeding ran). Never delete
                // patient data from the seeding path; surface the conflict so
                // the owner can resolve it deliberately.
                _logger.LogWarning(
                    "Admin phone {Phone} is owned by profile of user {OwnerUserId}; admin phone-login will resolve to that account.",
                    AdminPhone,
                    existingProfile.UserId);
            }
        }
        catch (Exception ex)
        {
            // Seeding must never break shell activation; the next activation retries.
            _logger.LogError(ex, "Banafsheh.Identity admin seeding failed; will retry on next activation.");
        }

        // Owner-requested e2e test accounts (fix 7) — env-flagged, never
        // provisioned silently into production. Runs AFTER the admin seeding
        // and after AutoSetup (ActivatedAsync), so the Patient role already
        // exists (no recipe race).
        await SeedTestAccountsAsync();
    }

    /// <summary>
    /// Seeds the owner-requested test PATIENT when Banafsheh:Seeding:TestAccounts=true:
    ///   email   : test@user.com
    ///   mobile  : 09152345678
    ///   password: same gate as the admin account (Banafsheh:Seeding:AdminPassword,
    ///             Development fallback 123456789)
    ///   role    : Patient (patient panel only — must land on /dashboard)
    /// Idempotent, converges on every activation, never breaks activation.
    /// </summary>
    private async Task SeedTestAccountsAsync()
    {
        if (!string.Equals(
                _configuration["Banafsheh:Seeding:TestAccounts"],
                "true",
                StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        try
        {
            const string TestEmail = "test@user.com";
            const string TestPhone = "09152345678";

            var configured = _configuration["Banafsheh:Seeding:AdminPassword"];
            var password = !string.IsNullOrWhiteSpace(configured)
                ? configured
                : string.Equals(_environment.EnvironmentName, "Development", StringComparison.OrdinalIgnoreCase)
                    ? DevelopmentFallbackPassword
                    : null;

            if (string.IsNullOrWhiteSpace(password))
            {
                _logger.LogWarning(
                    "Test account seeding skipped: set Banafsheh__Seeding__AdminPassword to provision test@user.com in this environment.");
                return;
            }

            var user = await _userManager.FindByEmailAsync(TestEmail)
                ?? await _userManager.FindByNameAsync(TestPhone);

            if (user is null)
            {
                // Username mirrors the registration flow (UserName = phone).
                user = new OrchardCore.Users.Models.User
                {
                    UserName = TestPhone,
                    Email = TestEmail,
                    EmailConfirmed = true,
                    PhoneNumber = TestPhone,
                    PhoneNumberConfirmed = true,
                };

                var create = await _userManager.CreateAsync(user);
                if (!create.Succeeded)
                {
                    _logger.LogWarning(
                        "Could not seed the test patient account {Email}: {Errors}",
                        TestEmail,
                        string.Join("; ", create.Errors.Select(e => e.Description)));
                    return;
                }
                _logger.LogInformation("Seeded test patient account ({Phone})", TestPhone);
            }

            var orchard = (OrchardCore.Users.Models.User)user;

            if (!await _userManager.CheckPasswordAsync(user, password))
            {
                orchard.PasswordHash = _userManager.PasswordHasher.HashPassword(orchard, password);
                var update = await _userManager.UpdateAsync(orchard);
                if (!update.Succeeded)
                {
                    _logger.LogWarning(
                        "Could not set the test patient password for {Email}: {Errors}",
                        TestEmail,
                        string.Join("; ", update.Errors.Select(e => e.Description)));
                    return;
                }
            }

            try
            {
                await _userManager.AddToRoleAsync(user, ClinicConstants.Roles.Patient);
            }
            catch (Exception roleEx)
            {
                _logger.LogWarning(roleEx, "Patient role not available yet for the test account; will retry on next activation.");
            }

            // PatientProfileRecord so the mobile identifier resolves at login
            // and OTP delivery targets the right number.
            var userId = orchard.UserId ?? orchard.UserName;
            var phone = PhoneNormalizer.Normalize(TestPhone);

            var existingProfile = await _session.Query<PatientProfileRecord, PatientProfileIndex>()
                .Where(x => x.NormalizedPhoneNumber == phone).FirstOrDefaultAsync();

            if (existingProfile is null)
            {
                await _session.SaveAsync(new PatientProfileRecord
                {
                    UserId = userId,
                    NormalizedPhoneNumber = phone,
                    PhoneNumber = TestPhone,
                    FullName = "کاربر آزمایشی",
                    Email = TestEmail,
                    IsVerified = true,
                    IsActive = true,
                    CreatedAtUtc = DateTime.UtcNow,
                });
                await _session.SaveChangesAsync();
                _logger.LogInformation("Seeded test patient profile ({Phone})", TestPhone);
            }
            else if (!string.Equals(existingProfile.UserId, userId, StringComparison.Ordinal))
            {
                _logger.LogWarning(
                    "Test phone {Phone} is owned by profile of user {OwnerUserId}; test phone-login will resolve to that account.",
                    TestPhone,
                    existingProfile.UserId);
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Banafsheh.Identity test account seeding failed; will retry on next activation.");
        }
    }
}
