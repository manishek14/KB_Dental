using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Banafsheh.Identity.Models;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Banafsheh.Shared;
using YesSql;

namespace Banafsheh.Identity.Services;

/// <summary>Sends SMS messages (OTP codes) to patients.</summary>
public interface ISmsSender
{
    Task SendAsync(string phoneNumber, string message);
}

/// <summary>
/// Development SMS sender: logs the message. Wire a real provider
/// (Kavenegar / SMS.ir) here when going to production.
/// </summary>
public class LoggingSmsSender : ISmsSender
{
    private readonly ILogger<LoggingSmsSender> _logger;

    public LoggingSmsSender(ILogger<LoggingSmsSender> logger)
    {
        _logger = logger;
    }

    public Task SendAsync(string phoneNumber, string message)
    {
        // SECURITY: OTP codes must never be written to logs (Phase 14).
        // The message body contains the code, so only the destination is
        // logged. In Development the code is available via the API response
        // (OtpIssueResult.DebugCode); a real SMS provider will deliver it.
        _logger.LogInformation("SMS to {PhoneNumber}: [body suppressed — OTP codes are never logged]", phoneNumber);
        return Task.CompletedTask;
    }
}

/// <summary>
/// Issues and verifies one-time passwords. Codes are stored hashed
/// (SHA-256 of code + signing secret), expire after 5 minutes and allow
/// at most 5 verification attempts.
/// </summary>
public interface IOtpService
{
    /// <summary>Creates a new OTP for the destination/purpose and sends it by SMS.</summary>
    Task<OtpIssueResult> IssueAsync(string phoneNumber, string purpose);

    /// <summary>Verifies and consumes an OTP. Returns false when invalid/expired/too many attempts.</summary>
    Task<bool> VerifyAsync(string phoneNumber, string purpose, string code);
}

public record OtpIssueResult(string? DebugCode, DateTime ExpiresAtUtc);

public class OtpService : IOtpService
{
    private const int CodeLength = 6;
    private static readonly TimeSpan Expiry = TimeSpan.FromMinutes(5);
    private const int MaxAttempts = 5;

    private readonly ISession _session;
    private readonly ISmsSender _smsSender;
    private readonly string _secret;
    private readonly bool _isDevelopment;
    private readonly ILogger<OtpService> _logger;

    public OtpService(
        ISession session,
        ISmsSender smsSender,
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        Microsoft.AspNetCore.Hosting.IWebHostEnvironment environment,
        ILogger<OtpService> logger)
    {
        _session = session;
        _smsSender = smsSender;
        _secret = BanafshehJwtOptions.GetSigningKey(configuration);
        _isDevelopment = environment.IsDevelopment();
        _logger = logger;
    }

    public async Task<OtpIssueResult> IssueAsync(string phoneNumber, string purpose)
    {
        // Invalidate previous outstanding codes for the same destination/purpose.
        var previous = await _session.Query<OtpCodeRecord, Indexes.OtpCodeIndex>()
            .Where(x => x.DestinationType == "Phone" && x.DestinationValue == phoneNumber && x.Purpose == purpose)
            .ListAsync();

        foreach (var old in previous)
        {
            _session.Delete(old);
        }

        var code = RandomNumberGenerator.GetInt32(0, (int)Math.Pow(10, CodeLength))
            .ToString(CultureInfo.InvariantCulture)
            .PadLeft(CodeLength, '0');

        var record = new OtpCodeRecord
        {
            DestinationType = "Phone",
            DestinationValue = phoneNumber,
            Purpose = purpose,
            CodeHash = Hash(code),
            ExpiresAtUtc = DateTime.UtcNow.Add(Expiry),
            CreatedAtUtc = DateTime.UtcNow,
        };

        await _session.SaveAsync(record);
        await _session.SaveChangesAsync();

        var message = purpose == OtpCodeRecord.PurposeRegister
            ? $"Welcome to Banafsheh Dental Clinic. Your verification code is {code}"
            : $"Banafsheh Dental Clinic login code: {code}";

        await _smsSender.SendAsync(phoneNumber, message);

        _logger.LogInformation("Issued {Purpose} OTP to {Phone}", purpose, phoneNumber);

        return new OtpIssueResult(_isDevelopment ? code : null, record.ExpiresAtUtc);
    }

    public async Task<bool> VerifyAsync(string phoneNumber, string purpose, string code)
    {
        var record = await _session.Query<OtpCodeRecord, Indexes.OtpCodeIndex>()
            .Where(x => x.DestinationType == "Phone" && x.DestinationValue == phoneNumber && x.Purpose == purpose)
            .FirstOrDefaultAsync();

        if (record is null || record.ConsumedAtUtc is not null)
        {
            return false;
        }

        if (record.Attempts >= MaxAttempts)
        {
            return false;
        }

        if (record.ExpiresAtUtc < DateTime.UtcNow)
        {
            return false;
        }

        record.Attempts++;

        if (!string.Equals(record.CodeHash, Hash(code.Trim()), StringComparison.Ordinal))
        {
            await _session.SaveAsync(record);
            await _session.SaveChangesAsync();
            return false;
        }

        record.ConsumedAtUtc = DateTime.UtcNow;
        await _session.SaveAsync(record);
        await _session.SaveChangesAsync();
        return true;
    }

    private string Hash(string code)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(code + ":" + _secret));
        return Convert.ToHexString(bytes);
    }
}
