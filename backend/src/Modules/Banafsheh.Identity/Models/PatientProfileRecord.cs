namespace Banafsheh.Identity.Models;

/// <summary>
/// Clinic-side profile of a patient, keyed by the Orchard user id.
/// The normalized phone number is the unique mobile identity.
/// </summary>
public class PatientProfileRecord
{
    public long Id { get; set; }

    /// <summary>Orchard user id.</summary>
    public string UserId { get; set; } = string.Empty;

    /// <summary>Normalized (digits only, e.g. 09121234567).</summary>
    public string NormalizedPhoneNumber { get; set; } = string.Empty;

    /// <summary>Optional display phone (as typed by the patient).</summary>
    public string PhoneNumber { get; set; } = string.Empty;

    public string FullName { get; set; } = string.Empty;

    public string? Email { get; set; }

    /// <summary>True once the mobile number has been verified by OTP.</summary>
    public bool IsVerified { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>Refresh token issued alongside JWT access tokens (only the hash is stored).</summary>
public class RefreshTokenRecord
{
    public long Id { get; set; }

    public string UserId { get; set; } = string.Empty;

    /// <summary>SHA-256 hash of the token string.</summary>
    public string TokenHash { get; set; } = string.Empty;

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? RevokedAtUtc { get; set; }

    /// <summary>Hash of the refresh token that replaced this one (rotation).</summary>
    public string? ReplacedByTokenHash { get; set; }
}

/// <summary>One-time password sent to a phone (or email) for a given purpose.</summary>
public class OtpCodeRecord
{
    public const string PurposeRegister = "Register";
    public const string PurposeLogin = "Login";

    public long Id { get; set; }

    /// <summary>"Phone" or "Email".</summary>
    public string DestinationType { get; set; } = "Phone";

    public string DestinationValue { get; set; } = string.Empty;

    public string Purpose { get; set; } = PurposeRegister;

    /// <summary>SHA-256 hash of the numeric code.</summary>
    public string CodeHash { get; set; } = string.Empty;

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public int Attempts { get; set; }

    public DateTime? ConsumedAtUtc { get; set; }
}
