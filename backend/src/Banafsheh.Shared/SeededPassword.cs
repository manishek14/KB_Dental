using System.Security.Cryptography;
using System.Text;

namespace Banafsheh.Shared;

/// <summary>
/// Random password generator for seeded accounts (doctor users, demo patient).
///
/// WHY THIS EXISTS: Orchard Core's default ASP.NET Core Identity policy
/// requires at least one digit AND at least one non-alphanumeric character.
/// Pure-hex random values (the previous fallback) silently fail that policy,
/// which left freshly-set-up sites without any linked doctor — i.e. nothing
/// bookable. This generator guarantees every common password rule is met
/// while keeping the value fully random and never logged or persisted.
/// </summary>
public static class SeededPassword
{
    // Symbols safe for ASP.NET Identity and for shell/env quoting.
    private const string Symbols = "!@#$%^&*()-_=+";
    private const string Lower = "abcdefghijkmnopqrstuvwxyz";
    private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Digits = "23456789";

    /// <summary>
    /// Generates a 24+ character password with a guaranteed mix of lower-case,
    /// upper-case, digits and symbols. All positions are cryptographically random.
    /// </summary>
    public static string Generate()
    {
        // One guaranteed character per policy class...
        var required = new[]
        {
            Lower[RandomNumberGenerator.GetInt32(Lower.Length)],
            Upper[RandomNumberGenerator.GetInt32(Upper.Length)],
            Digits[RandomNumberGenerator.GetInt32(Digits.Length)],
            Symbols[RandomNumberGenerator.GetInt32(Symbols.Length)],
        };

        // ...then fill the remaining body from the full alphabet.
        const int bodyLength = 20;
        const string alphabet = Lower + Upper + Digits + Symbols;
        var body = new char[bodyLength];
        for (var i = 0; i < bodyLength; i++)
        {
            body[i] = alphabet[RandomNumberGenerator.GetInt32(alphabet.Length)];
        }

        // Interleave the guaranteed characters at random positions so no
        // predictable suffix pattern exists.
        var all = new char[bodyLength + required.Length];
        body.CopyTo(all, 0);
        required.CopyTo(all, bodyLength);
        // Fisher-Yates shuffle.
        for (var i = all.Length - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(i + 1);
            (all[i], all[j]) = (all[j], all[i]);
        }

        return new string(all);
    }
}
