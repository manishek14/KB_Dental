using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Banafsheh.Identity.Services;

/// <summary>
/// Production SMS provider (Kavenegar — Iranian SMS gateway, appropriate for
/// the clinic's patient base).
///
/// SECURITY: the OTP code lives inside the message body, so ONLY the
/// destination number is ever logged — never the body, never the code.
///
/// RELIABILITY: a provider error THROWS (the OTP API returns a real failure
/// to the patient) — a production sender must never simulate success.
/// Configuration (appsettings / environment):
///   Banafsheh:Sms:Provider  = "Kavenegar"
///   Banafsheh:Sms:ApiKey    = Kavenegar API key (MANDATORY)
///   Banafsheh:Sms:Sender    = optional approved line number
/// </summary>
public class KavenegarSmsSender : ISmsSender
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(10) };

    private const string ApiBase = "https://api.kavenegar.com/v1/";

    private readonly string _apiKey;
    private readonly string? _sender;
    private readonly ILogger<KavenegarSmsSender> _logger;

    public KavenegarSmsSender(IConfiguration configuration, ILogger<KavenegarSmsSender> logger)
    {
        _apiKey = configuration["Banafsheh:Sms:ApiKey"]?.Trim() ?? "";
        _sender = configuration["Banafsheh:Sms:Sender"]?.Trim();
        _logger = logger;

        if (string.IsNullOrWhiteSpace(_apiKey))
        {
            throw new InvalidOperationException(
                "KavenegarSmsSender requires Banafsheh:Sms:ApiKey (env Banafsheh__Sms__ApiKey).");
        }
    }

    public async Task SendAsync(string phoneNumber, string message)
    {
        // SECURITY: never include `message` (OTP code) in logs.
        try
        {
            var query = new List<string>
            {
                $"receptor={Uri.EscapeDataString(phoneNumber)}",
                $"message={Uri.EscapeDataString(message)}",
            };
            if (!string.IsNullOrWhiteSpace(_sender))
            {
                query.Add($"sender={Uri.EscapeDataString(_sender)}");
            }

            var url = $"{ApiBase}{_apiKey}/sms/send.json?{string.Join("&", query)}";

            using var response = await Http.GetAsync(url);
            var body = await response.Content.ReadAsStringAsync();

            if (response.StatusCode != HttpStatusCode.OK)
            {
                throw new InvalidOperationException(
                    $"sms_send_failed: Kavenegar returned HTTP {(int)response.StatusCode} for receptor {phoneNumber}.");
            }

            // Kavenegar envelope: { "return": { "status": 200, "message": "..." } }
            using var document = JsonDocument.Parse(body);
            var status = document.RootElement
                .GetProperty("return")
                .GetProperty("status")
                .GetInt32();

            if (status != 200)
            {
                throw new InvalidOperationException(
                    $"sms_send_failed: Kavenegar status {status} for receptor {phoneNumber}.");
            }

            _logger.LogInformation("SMS delivered to {PhoneNumber} via Kavenegar.", phoneNumber);
        }
        catch (InvalidOperationException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "SMS delivery failed for {PhoneNumber}.", phoneNumber);
            throw new InvalidOperationException(
                $"sms_send_failed: could not reach the SMS provider for receptor {phoneNumber}.", ex);
        }
    }
}

/// <summary>
/// Development-only sender: logs the DELIVERY (destination) without the body
/// (OTP codes are never logged — Phase 14). In Development the OTP code is
/// also exposed through the API response (OtpIssueResult.DebugCode).
/// </summary>
public sealed class UnconfiguredSmsSender : ISmsSender
{
    private readonly ILogger<UnconfiguredSmsSender> _logger;

    public UnconfiguredSmsSender(ILogger<UnconfiguredSmsSender> logger)
    {
        _logger = logger;
    }

    public Task SendAsync(string phoneNumber, string message)
    {
        _logger.LogCritical(
            "SMS SENDING IS NOT CONFIGURED: set Banafsheh:Sms:Provider=Kavenegar and Banafsheh:Sms:ApiKey " +
            "(env Banafsheh__Sms__Provider / Banafsheh__Sms__ApiKey). OTP delivery cannot be simulated in this environment.");

        throw new InvalidOperationException(
            "sms_not_configured: no SMS provider is configured for this environment. " +
            "Set Banafsheh:Sms:Provider=Kavenegar + Banafsheh:Sms:ApiKey — OTP delivery is required and is never simulated.");
    }
}

/// <summary>
/// Environment-aware ISmsSender selector:
///  - Kavenegar configured  -> real provider (any environment);
///  - Development otherwise -> LoggingSmsSender (dev-only behaviour);
///  - Production otherwise  -> UnconfiguredSmsSender: FAILS LOUDLY. OTP
///    delivery is never simulated when SMS settings are missing.
/// </summary>
public class SmsSenderSelector : ISmsSender
{
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly ILoggerFactory _loggerFactory;
    private readonly ILogger<SmsSenderSelector> _logger;

    public SmsSenderSelector(
        IConfiguration configuration,
        IWebHostEnvironment environment,
        ILoggerFactory loggerFactory,
        ILogger<SmsSenderSelector> logger)
    {
        _configuration = configuration;
        _environment = environment;
        _loggerFactory = loggerFactory;
        _logger = logger;
    }

    public async Task SendAsync(string phoneNumber, string message)
    {
        await Resolve().SendAsync(phoneNumber, message);
    }

    private ISmsSender Resolve()
    {
        var provider = _configuration["Banafsheh:Sms:Provider"]?.Trim();
        var apiKey = _configuration["Banafsheh:Sms:ApiKey"]?.Trim();

        if (string.Equals(provider, "Kavenegar", StringComparison.OrdinalIgnoreCase))
        {
            return new KavenegarSmsSender(_configuration, _loggerFactory.CreateLogger<KavenegarSmsSender>());
        }

        if (_environment.IsDevelopment())
        {
            return new LoggingSmsSender(_loggerFactory.CreateLogger<LoggingSmsSender>());
        }

        if (string.IsNullOrWhiteSpace(provider) && string.IsNullOrWhiteSpace(apiKey))
        {
            _logger.LogCritical(
                "SMS provider missing in {Environment}: OTP delivery cannot be simulated.",
                _environment.EnvironmentName);
        }
        else
        {
            _logger.LogCritical(
                "Unsupported SMS provider '{Provider}' in {Environment}: supported value is 'Kavenegar'.",
                provider, _environment.EnvironmentName);
        }

        return new UnconfiguredSmsSender(_loggerFactory.CreateLogger<UnconfiguredSmsSender>());
    }
}
