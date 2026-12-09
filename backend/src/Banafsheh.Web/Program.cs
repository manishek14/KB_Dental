using Banafsheh.Web;
using Microsoft.AspNetCore.HttpOverrides;
using OrchardCore;

var builder = WebApplication.CreateBuilder(args);

builder.Logging.ClearProviders();
builder.Logging.AddConsole();

// ---------------------------------------------------------------------------
// AutoSetup bootstrap — guarantees the Default tenant can be created on a
// clean installation.
//
// WHY: OrchardCore.AutoSetup validates its tenant definitions with
// DataAnnotations; a missing AdminPassword aborts first-run setup with
//   "AutoSetup did not start, configuration has following errors:
//    The AdminPassword field is required."
// and the site never boots. The password is resolved here, in a safe order:
//
//   1. OrchardCore:OrchardCore_AutoSetup:Tenants:0:AdminPassword
//      (platform env: OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword,
//       or ORCHARD_ADMIN_PASSWORD forwarded by backend/run-dev.sh and Docker)
//   2. Banafsheh:Setup:AdminPassword (documented alias,
//      env: Banafsheh__Setup__AdminPassword)
//   3. Development only: a strong RANDOM password is generated (never
//      committed to source control), logged once for the local developer and
//      persisted to App_Data/admin-setup-credentials.json (App_Data/ is
//      git-ignored). Written only when the SQLite database file is absent,
//      i.e. on a genuine first run — later restarts reuse the existing DB and
//      never re-run setup nor rotate the password.
//   4. Production: fails fast with an explicit message naming the required
//      environment variables (no silent fallback, no shipped default).
//
// The generated value is injected into the configuration so the AutoSetup
// module binds it exactly like an explicitly configured password.
// ---------------------------------------------------------------------------
const string AdminPasswordKey = "OrchardCore:OrchardCore_AutoSetup:Tenants:0:AdminPassword";
const string AliasPasswordKey = "Banafsheh:Setup:AdminPassword";
const string CredentialsFile = "App_Data/admin-setup-credentials.json";

var adminPassword = builder.Configuration[AdminPasswordKey];
var aliasPassword = builder.Configuration[AliasPasswordKey];
var isDevelopment = builder.Environment.IsDevelopment();

if (string.IsNullOrWhiteSpace(adminPassword) && !string.IsNullOrWhiteSpace(aliasPassword))
{
    adminPassword = aliasPassword;
    builder.Configuration[AdminPasswordKey] = adminPassword;
}

if (string.IsNullOrWhiteSpace(adminPassword))
{
    // A fresh install is detected by the absence of the tenant's SQLite
    // database. With the Sqlite provider Orchard Core always stores the shell
    // database at App_Data/Sites/<shellIdentity>/<DatabaseName> (by default
    // Sites/Default/OrchardCore.db) regardless of DatabaseConnectionString,
    // so both the canonical path and the legacy configured path are checked.
    // When the database exists the tenant is already configured and AutoSetup
    // will not run again, so resolving a password then would be both
    // unnecessary and misleading.
    var contentRoot = builder.Environment.ContentRootPath;
    var canonicalDatabaseFile = Path.Combine(contentRoot, "App_Data", "Sites", "Default", "OrchardCore.db");
    var legacyDatabaseFile = Path.Combine(contentRoot, "App_Data", "banafsheh.db");
    var isFreshInstall = !File.Exists(canonicalDatabaseFile) && !File.Exists(legacyDatabaseFile);

    if (isDevelopment && isFreshInstall)
    {
        adminPassword = Banafsheh.Shared.SeededPassword.Generate();
        builder.Configuration[AdminPasswordKey] = adminPassword;

        var adminUsername = builder.Configuration["OrchardCore:OrchardCore_AutoSetup:Tenants:0:AdminUsername"];
        var adminEmail = builder.Configuration["OrchardCore:OrchardCore_AutoSetup:Tenants:0:AdminEmail"];

        try
        {
            Directory.CreateDirectory(Path.Combine(contentRoot, "App_Data"));
            var credentials = new
            {
                note = "Auto-generated on first run (Development). Delete this file together with App_Data/banafsheh.db to reset the site.",
                username = string.IsNullOrWhiteSpace(adminUsername) ? "admin" : adminUsername,
                email = string.IsNullOrWhiteSpace(adminEmail) ? "admin@banafshehdentalclinic.ir" : adminEmail,
                password = adminPassword,
                createdAtUtc = DateTime.UtcNow.ToString("O"),
            };
            await File.WriteAllTextAsync(
                Path.Combine(contentRoot, CredentialsFile),
                System.Text.Json.JsonSerializer.Serialize(credentials, new System.Text.Json.JsonSerializerOptions { WriteIndented = true }));
        }
        catch (IOException ex)
        {
            // The console log below still carries the credentials; a missing
            // file must not block startup.
            Console.Error.WriteLine($"Could not persist {CredentialsFile}: {ex.Message}");
        }

        Console.WriteLine(
            "Banafsheh AutoSetup: generated a random administrator password for first-run setup " +
            $"(Development). Credentials stored in {CredentialsFile} " +
            $"and printed here once: username='{(string.IsNullOrWhiteSpace(adminUsername) ? "admin" : adminUsername)}' password='{adminPassword}'");
    }
    else if (isFreshInstall)
    {
        throw new InvalidOperationException(
            "AutoSetup cannot create the Default tenant: no administrator password was provided. " +
            "Set OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword (or ORCHARD_ADMIN_PASSWORD " +
            "which backend/run-dev.sh and docker-compose forward automatically, or Banafsheh__Setup__AdminPassword) " +
            "and restart. In Development a password is generated automatically when none is configured.");
    }
    // Fresh-install = false and no password configured: the tenant is already
    // set up, first-run setup will be skipped — nothing to do.
}

// Auto-setup the Default tenant on the first request (SQLite + Banafsheh.Setup recipe).
builder.Services
    .AddOrchardCms()
    .AddSetupFeatures("OrchardCore.AutoSetup");

// The host sits behind Caddy / the sandbox gateway: honor X-Forwarded-* headers.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders =
        ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

// Allow direct browser calls from the Next.js dev origin.
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader()));

var app = builder.Build();

// The Orchard backend is published under the /orchard path prefix so the same
// origin (preview host) serves both the Next.js frontend and the Orchard backend.
var pathBase = builder.Configuration["Banafsheh:PathBase"];
if (!string.IsNullOrWhiteSpace(pathBase))
{
    app.UsePathBase(pathBase);
}

app.UseForwardedHeaders();
app.UseCors();
app.UseStaticFiles();

// Banafsheh admin theme (#104E6F): inject the brand stylesheet into Orchard UI pages.
app.UseMiddleware<BanafshehAdminThemeMiddleware>();

app.UseOrchardCore();

app.Run();
