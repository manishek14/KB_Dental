using Banafsheh.Web;
using Microsoft.AspNetCore.HttpOverrides;
using OrchardCore;

var builder = WebApplication.CreateBuilder(args);

builder.Logging.ClearProviders();
builder.Logging.AddConsole();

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
