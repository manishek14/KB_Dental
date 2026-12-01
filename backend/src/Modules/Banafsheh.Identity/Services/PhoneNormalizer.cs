using System.Text.RegularExpressions;

namespace Banafsheh.Identity.Services;

/// <summary>
/// Normalizes Iranian mobile numbers: converts Persian/Arabic digits to Latin,
/// strips separators, maps the +98 international prefix to 0.
/// </summary>
public static class PhoneNormalizer
{
    private static readonly Regex DigitsOnly = new("[^0-9]", RegexOptions.Compiled);
    private static readonly Regex MobilePattern = new(@"^09\d{9}$", RegexOptions.Compiled);
    private static readonly Regex EmailPattern = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var text = input.Trim();

        // Persian (۰-۹) and Arabic (٠-٩) digits.
        var sb = new System.Text.StringBuilder(text.Length);
        foreach (var ch in text)
        {
            if (ch is >= '\u06F0' and <= '\u06F9')
            {
                sb.Append((char)('0' + (ch - '\u06F0')));
            }
            else if (ch is >= '\u0660' and <= '\u0669')
            {
                sb.Append((char)('0' + (ch - '\u0660')));
            }
            else
            {
                sb.Append(ch);
            }
        }
        text = sb.ToString();

        // International prefix +98 / 0098 -> 0
        text = text
            .Replace("+98", "0", StringComparison.Ordinal)
            .Replace("0098", "0", StringComparison.Ordinal)
            .Replace(" ", string.Empty, StringComparison.Ordinal)
            .Replace("-", string.Empty, StringComparison.Ordinal)
            .Replace("(", string.Empty, StringComparison.Ordinal)
            .Replace(")", string.Empty, StringComparison.Ordinal);

        text = DigitsOnly.Replace(text, string.Empty);

        if (text.Length == 10 && text.StartsWith('9'))
        {
            text = "0" + text;
        }

        return text;
    }

    public static bool IsValidMobile(string normalized) => MobilePattern.IsMatch(normalized);

    public static bool IsEmail(string input) =>
        !string.IsNullOrWhiteSpace(input) && EmailPattern.IsMatch(input.Trim());
}

/// <summary>Small helpers for identifiers coming from clients.</summary>
public static class IdentifierDetector
{
    /// <summary>Returns "Email" when the identifier looks like an email, otherwise "Phone".</summary>
    public static string Detect(string identifier) =>
        PhoneNormalizer.IsEmail(identifier) ? "Email" : "Phone";
}
