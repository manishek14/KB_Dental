using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Banafsheh.Identity.Services;

/// <summary>
/// SMS delivery failure carrying a STABLE, NON-SECRET error code that the API
/// layer can surface to the patient UI (which renders concise localized
/// alerts, e.g. "api-key معتبر نمی‌باشد" for sms_api_key_invalid).
/// Codes: sms_api_key_invalid | sms_send_failed | sms_not_configured.
/// SECURITY: the message never contains the API key, the OTP code or the
/// SMS body — only the destination number and provider status codes.
/// </summary>
public class SmsSendException : InvalidOperationException
{
    public string Code { get; }

    public SmsSendException(string code, string message, Exception? inner = null)
        : base(message, inner)
    {
        Code = code;
    }
}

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
                // 401/403 => the API key itself was rejected (wrong/revoked key).
                if ((int)response.StatusCode is 401 or 403)
                {
                    throw new SmsSendException(
                        "sms_api_key_invalid",
                        $"sms_api_key_invalid: Kavenegar rejected the credentials with HTTP {(int)response.StatusCode} for receptor {phoneNumber}.");
                }

                throw new SmsSendException(
                    "sms_send_failed",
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
                // Envelope status 401/403 also means the key/account was rejected.
                if (status is 401 or 403)
                {
                    throw new SmsSendException(
                        "sms_api_key_invalid",
                        $"sms_api_key_invalid: Kavenegar status {status} for receptor {phoneNumber}.");
                }

                throw new SmsSendException(
                    "sms_send_failed",
                    $"sms_send_failed: Kavenegar status {status} for receptor {phoneNumber}.");
            }

            _logger.LogInformation("SMS delivered to {PhoneNumber} via Kavenegar.", phoneNumber);
        }
        catch (SmsSendException)
        {
            // More-derived type first (SmsSendException : InvalidOperationException).
            throw;
        }
        catch (InvalidOperationException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "SMS delivery failed for {PhoneNumber}.", phoneNumber);
            throw new SmsSendException(
                "sms_send_failed",
                $"sms_send_failed: could not reach the SMS provider for receptor {phoneNumber}.", ex);
        }
    }
}

/// <summary>
/// Production SMS provider (SMS.ir — Iranian SMS gateway).
///
/// SMS.ir "verify" sends an APPROVED TEMPLATE (not free text): the OTP code
/// is passed as a template parameter. The template used here is an OTP
/// template whose single parameter is "CODE" (the parameter name is
/// configurable — some templates use a different name).
///
/// SECURITY: the OTP code lives inside the message body, so ONLY the
/// destination number is ever logged — never the body, never the code, never
/// the API key.
///
/// RELIABILITY: a provider error THROWS (the OTP API returns a real failure
/// to the patient) — a production sender must never simulate success.
/// Configuration (appsettings / environment):
///   Banafsheh:Sms:Provider          = "SmsIr"
///   Banafsheh:Sms:ApiKey            = SMS.ir x-api-key (MANDATORY)
///   Banafsheh:Sms:TemplateId        = approved OTP template id (MANDATORY)
///   Banafsheh:Sms:CodeParameterName = template parameter holding the code
///                                     (default "CODE")
/// </summary>
public class SmsIrSmsSender : ISmsSender
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(10) };

    private const string ApiBase = "https://api.sms.ir/v1/";

    // The OtpService composes a body containing exactly one numeric code
    // (CodeLength = 6 today). Match a bounded numeric word and take the FIRST
    // occurrence; the message bodies contain no other numeric words.
    private static readonly Regex OtpCodePattern = new(@"\b\d{4,8}\b", RegexOptions.Compiled);

    private readonly string _apiKey;
    private readonly int _templateId;
    private readonly string _codeParameterName;
    private readonly ILogger<SmsIrSmsSender> _logger;

    public SmsIrSmsSender(IConfiguration configuration, ILogger<SmsIrSmsSender> logger)
    {
        _logger = logger;
        _apiKey = configuration["Banafsheh:Sms:ApiKey"]?.Trim() ?? "";
        var codeParameterName = configuration["Banafsheh:Sms:CodeParameterName"]?.Trim();
        _codeParameterName = string.IsNullOrWhiteSpace(codeParameterName) ? "CODE" : codeParameterName;

        if (string.IsNullOrWhiteSpace(_apiKey))
        {
            throw new InvalidOperationException(
                "SmsIrSmsSender requires Banafsheh:Sms:ApiKey (env Banafsheh__Sms__ApiKey).");
        }

        if (!int.TryParse(configuration["Banafsheh:Sms:TemplateId"]?.Trim(),
                NumberStyles.Integer, CultureInfo.InvariantCulture, out _templateId) || _templateId <= 0)
        {
            throw new InvalidOperationException(
                "SmsIrSmsSender requires a valid Banafsheh:Sms:TemplateId (env Banafsheh__Sms__TemplateId) — the approved OTP template id from the SMS.ir panel.");
        }
    }

    public async Task SendAsync(string phoneNumber, string message)
    {
        // SECURITY: never include `message` (OTP code) in logs. The code is
        // extracted here but never logged, never included in error text.
        var code = OtpCodePattern.Match(message).Value;
        if (string.IsNullOrEmpty(code))
        {
            throw new InvalidOperationException(
                $"sms_send_failed: no OTP code found in the message body for receptor {phoneNumber}.");
        }

        try
        {
            var payload = JsonSerializer.Serialize(new
            {
                mobile = phoneNumber,
                templateId = _templateId,
                parameters = new[] { new { name = _codeParameterName, value = code } },
            });

            using var content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{ApiBase}send/verify");
            request.Headers.TryAddWithoutValidation("x-api-key", _apiKey);
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            request.Content = content;

            using var response = await Http.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            if (response.StatusCode != HttpStatusCode.OK)
            {
                // 401/403 => the x-api-key was rejected (invalid/revoked key).
                if ((int)response.StatusCode is 401 or 403)
                {
                    throw new SmsSendException(
                        "sms_api_key_invalid",
                        $"sms_api_key_invalid: SMS.ir rejected the api-key with HTTP {(int)response.StatusCode} for receptor {phoneNumber}.");
                }

                throw new SmsSendException(
                    "sms_send_failed",
                    $"sms_send_failed: SMS.ir returned HTTP {(int)response.StatusCode} for receptor {phoneNumber}.");
            }

            // SMS.ir envelope: { "status": 1, "message": "...", "data": ... }
            // status == 1 is success; anything else is a provider failure
            // (104 = invalid mobile(s), auth errors, template errors, ...).
            using var document = JsonDocument.Parse(body);
            var status = document.RootElement.GetProperty("status").GetInt32();

            if (status != 1)
            {
                throw new SmsSendException(
                    "sms_send_failed",
                    $"sms_send_failed: SMS.ir status {status} for receptor {phoneNumber}.");
            }

            _logger.LogInformation("SMS delivered to {PhoneNumber} via SMS.ir (template).", phoneNumber);
        }
        catch (SmsSendException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "SMS delivery failed for {PhoneNumber}.", phoneNumber);
            throw new SmsSendException(
                "sms_send_failed",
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
            "SMS SENDING IS NOT CONFIGURED: set Banafsheh:Sms:Provider=SmsIr (or Kavenegar) with Banafsheh:Sms:ApiKey " +
            "(env Banafsheh__Sms__Provider / Banafsheh__Sms__ApiKey). OTP delivery cannot be simulated in this environment.");

        throw new SmsSendException(
            "sms_not_configured",
            "sms_not_configured: no SMS provider is configured for this environment. " +
            "Set Banafsheh:Sms:Provider=SmsIr (or Kavenegar) + Banafsheh:Sms:ApiKey — OTP delivery is required and is never simulated.");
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
        ISmsSender sender;
        try
        {
            sender = Resolve();
        }
        catch (InvalidOperationException ex)
        {
            // Missing/invalid provider configuration surfaces as a classified
            // failure instead of an unhandled 500.
            throw new SmsSendException("sms_not_configured", ex.Message, ex);
        }

        await sender.SendAsync(phoneNumber, message);
    }

    private ISmsSender Resolve()
    {
        var provider = _configuration["Banafsheh:Sms:Provider"]?.Trim();
        var apiKey = _configuration["Banafsheh:Sms:ApiKey"]?.Trim();

        if (string.Equals(provider, "SmsIr", StringComparison.OrdinalIgnoreCase))
        {
            return new SmsIrSmsSender(_configuration, _loggerFactory.CreateLogger<SmsIrSmsSender>());
        }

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
                "Unsupported SMS provider '{Provider}' in {Environment}: supported values are 'SmsIr' and 'Kavenegar'.",
                provider, _environment.EnvironmentName);
        }

        return new UnconfiguredSmsSender(_loggerFactory.CreateLogger<UnconfiguredSmsSender>());
    }
}
