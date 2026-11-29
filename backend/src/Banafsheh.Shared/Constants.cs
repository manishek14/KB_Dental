namespace Banafsheh.Shared;

/// <summary>
/// Shared constants for all Banafsheh Dental Clinic modules.
/// </summary>
public static class ClinicConstants
{
    public const string ClinicName = "Banafsheh Dental Clinic";
    public const string Website = "https://banafshehdentalclinic.ir";

    /// <summary>Lifecycle statuses of an appointment.</summary>
    public static class AppointmentStatuses
    {
        public const string Pending = "Pending";
        public const string Confirmed = "Confirmed";
        public const string Completed = "Completed";
        public const string Cancelled = "Cancelled";
        public const string NoShow = "NoShow";
    }

    /// <summary>Application roles.</summary>
    public static class Roles
    {
        public const string Patient = "Patient";
        public const string Dentist = "Dentist";
        public const string Receptionist = "Receptionist";
        public const string Admin = "Admin";
    }

    /// <summary>Payment channels.</summary>
    public static class PaymentMethods
    {
        public const string Online = "Online";
        public const string InPerson = "InPerson";
    }
}
