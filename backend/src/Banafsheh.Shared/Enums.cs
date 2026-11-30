namespace Banafsheh.Shared;

/// <summary>Lifecycle status of a support ticket.</summary>
public enum TicketStatus
{
    Open = 0,
    InProgress = 1,
    WaitingForPatient = 2,
    Resolved = 3,
    Closed = 4
}

/// <summary>Priority of a support ticket.</summary>
public enum TicketPriority
{
    Low = 0,
    Normal = 1,
    High = 2,
    Urgent = 3
}

/// <summary>Status of an invoice.</summary>
public enum InvoiceStatus
{
    Unpaid = 0,
    Pending = 1,
    Paid = 2,
    Cancelled = 3,
    Refunded = 4,
    PartiallyRefunded = 5
}

/// <summary>Type of a user notification.</summary>
public enum NotificationType
{
    System = 0,
    Appointment = 1,
    Ticket = 2,
    Payment = 3
}
