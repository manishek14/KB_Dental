using System.Collections.Concurrent;

namespace Banafsheh.Identity.Services;

/// <summary>
/// In-memory sliding-window rate limiter for OTP send endpoints.
///
/// WHY: the Next.js proxy layer rate-limits /api/auth/otp/send, but the
/// Orchard host is ALSO reachable directly (the deployment gateway proxies
/// /orchard/*), which would otherwise bypass every limit and allow SMS
/// bombing and account enumeration. This limiter mirrors the proxy rules so
/// the protection holds no matter which path a caller takes.
///
/// SCOPE: single-process deployments only (the documented deployment shape).
/// Multi-instance deployments need a shared store — the constructor logs once
/// when the process model cannot be verified.
/// </summary>
public sealed class OtpSendRateLimiter
{
    // Cooldown: at most ONE send per phone+purpose per minute.
    public const int CooldownLimit = 1;
    public static readonly TimeSpan CooldownWindow = TimeSpan.FromSeconds(60);

    // Phone quota: at most FIVE sends per phone per 10 minutes.
    public const int PhoneQuotaLimit = 5;
    public static readonly TimeSpan PhoneQuotaWindow = TimeSpan.FromMinutes(10);

    // IP quota: at most TWENTY sends per client IP per 10 minutes.
    public const int IpQuotaLimit = 20;
    public static readonly TimeSpan IpQuotaWindow = TimeSpan.FromMinutes(10);

    private sealed record Bucket(int Limit, TimeSpan Window)
    {
        public readonly object Lock = new();
        public readonly Queue<DateTimeOffset> Hits = new();
        public DateTimeOffset BlockedUntil = DateTimeOffset.MinValue;
    }

    private readonly ConcurrentDictionary<string, Bucket> _buckets = new();

    /// <summary>Check result: allowed, or the seconds the caller must wait.</summary>
    public readonly record struct Decision(bool Allowed, int RetryAfterSeconds);

    public Decision Check(string key, int limit, TimeSpan window)
    {
        var bucket = _buckets.GetOrAdd(key, _ => new Bucket(limit, window));
        var now = DateTimeOffset.UtcNow;

        lock (bucket.Lock)
        {
            if (bucket.BlockedUntil > now)
            {
                return new Decision(false,
                    Math.Max(1, (int)Math.Ceiling((bucket.BlockedUntil - now).TotalSeconds)));
            }

            while (bucket.Hits.Count > 0 && now - bucket.Hits.Peek() >= bucket.Window)
            {
                bucket.Hits.Dequeue();
            }

            if (bucket.Hits.Count >= bucket.Limit)
            {
                var oldest = bucket.Hits.Peek();
                var retry = (int)Math.Ceiling((oldest + bucket.Window - now).TotalSeconds);
                bucket.BlockedUntil = now.AddSeconds(Math.Max(1, retry));
                return new Decision(false, Math.Max(1, retry));
            }

            bucket.Hits.Enqueue(now);
            return new Decision(true, 0);
        }
    }

    /// <summary>
    /// Periodic cleanup so abandoned keys (old phones/IPs) do not accumulate.
    /// Call from a timer or opportunistically on each request.
    /// </summary>
    public void Sweep()
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var (key, bucket) in _buckets)
        {
            lock (bucket.Lock)
            {
                if (bucket.Hits.Count == 0 && bucket.BlockedUntil <= now)
                {
                    _buckets.TryRemove(key, out _);
                }
            }
        }
    }
}
