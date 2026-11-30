namespace Banafsheh.Shared;

/// <summary>
/// Shared constants for all Banafsheh Dental Clinic modules.
/// </summary>
public static class ClinicConstants
{
    public const string ClinicName = "Banafsheh Dental Clinic";
    public const string Website = "https://banafshehdentalclinic.ir";

    /// <summary>Orchard feature ids that must exist for the Banafsheh stack.</summary>
    public static class FeatureIds
    {
        public const string Identity = "Banafsheh.Identity";
        public const string Clinic = "Banafsheh.Clinic";
        public const string Appointment = "Banafsheh.Appointment";
        public const string Support = "Banafsheh.Support";
        public const string Payment = "Banafsheh.Payment";
    }

    /// <summary>Content types managed by Banafsheh.Clinic.</summary>
    public static class ContentTypes
    {
        public const string Service = "Service";
        public const string Doctor = "Doctor";
    }

    /// <summary>Lifecycle statuses of an appointment (kept as strings for document storage).</summary>
    public static class AppointmentStatuses
    {
        public const string Pending = "Pending";
        public const string Confirmed = "Confirmed";
        public const string Completed = "Completed";
        public const string CancelledByPatient = "CancelledByPatient";
        public const string CancelledByClinic = "CancelledByClinic";
        public const string NoShow = "NoShow";

        public static readonly string[] All =
        [
            Pending, Confirmed, Completed, CancelledByPatient, CancelledByClinic, NoShow
        ];
    }

    /// <summary>Application roles (RBAC) agreed for the project.</summary>
    public static class Roles
    {
        public const string SuperAdmin = "SuperAdmin";
        public const string Admin = "Admin";
        public const string ContentManager = "ContentManager";
        public const string Patient = "Patient";

        public static readonly string[] All = [SuperAdmin, Admin, ContentManager, Patient];
    }

    /// <summary>Cancellation policy constants (configurable at code level for now).</summary>
    public static class CancellationPolicy
    {
        /// <summary>Cancellation is no longer allowed when the appointment is less than this many minutes away.</summary>
        public const int NoCancelWindowMinutes = 60;

        /// <summary>Appointments cancelled inside this many hours of the start time incur the penalty.</summary>
        public const int PenaltyWindowHours = 24;

        /// <summary>Percentage (0-100) of the price retained as a penalty.</summary>
        public const int PenaltyPercent = 15;
    }

    /// <summary>Payment channels.</summary>
    public static class PaymentMethods
    {
        public const string Online = "Online";
        public const string InPerson = "InPerson";
    }

    /// <summary>Attachment limits (FileAttachment is stored in the database).</summary>
    public static class Attachments
    {
        public const int MaxSizeBytes = 10 * 1024 * 1024; // 10 MB
        public const int MaxCountPerMessage = 5;
    }
}
