using Banafsheh.Appointment.Indexes;
using Banafsheh.Appointment.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using YesSql;

namespace Banafsheh.Appointment.Services;

/// <summary>
/// Aggregates the patient panel dashboard: appointments, unpaid invoices,
/// open support tickets and unread notifications.
/// </summary>
public interface IPatientDashboardService
{
    Task<PatientDashboardDto> GetDashboardAsync(string userId);
}

public class PatientDashboardService : IPatientDashboardService
{
    public const int MaxItemsPerSection = 10;

    private readonly ISession _session;
    private readonly IPaymentService _paymentService;
    private readonly ITicketService _ticketService;
    private readonly INotificationService _notificationService;

    public PatientDashboardService(
        ISession session,
        IPaymentService paymentService,
        ITicketService ticketService,
        INotificationService notificationService)
    {
        _session = session;
        _paymentService = paymentService;
        _ticketService = ticketService;
        _notificationService = notificationService;
    }

    public async Task<PatientDashboardDto> GetDashboardAsync(string userId)
    {
        var now = DateTime.UtcNow;

        // Upcoming: still active (Pending/Confirmed) and starting in the future, soonest first.
        var upcomingRecords = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.PatientUserId == userId)
            .Where(x => x.StartTime > now)
            .Where(x => x.Status == ClinicConstants.AppointmentStatuses.Pending ||
                        x.Status == ClinicConstants.AppointmentStatuses.Confirmed)
            .OrderBy(x => x.StartTime)
            .Take(MaxItemsPerSection)
            .ListAsync();

        // Past: everything else (already started, or terminal statuses), newest first.
        var pastRecords = await _session.Query<AppointmentRecord, AppointmentIndex>()
            .Where(x => x.PatientUserId == userId)
            .Where(x => x.StartTime <= now ||
                        x.Status == ClinicConstants.AppointmentStatuses.Completed ||
                        x.Status == ClinicConstants.AppointmentStatuses.CancelledByPatient ||
                        x.Status == ClinicConstants.AppointmentStatuses.CancelledByClinic ||
                        x.Status == ClinicConstants.AppointmentStatuses.NoShow)
            .OrderByDescending(x => x.StartTime)
            .Take(MaxItemsPerSection)
            .ListAsync();

        var unpaidInvoices = await _paymentService.GetUnpaidForUserAsync(userId);

        var tickets = await _ticketService.GetTicketsForUserAsync(userId);
        var openTickets = tickets.Count(t =>
            string.Equals(t.Status, TicketStatus.Open.ToString(), StringComparison.OrdinalIgnoreCase) ||
            string.Equals(t.Status, TicketStatus.InProgress.ToString(), StringComparison.OrdinalIgnoreCase));

        var unreadNotifications = await _notificationService.GetUnreadCountAsync(userId);

        return new PatientDashboardDto(
            upcomingRecords.Select(AppointmentMapper.ToDto).ToList(),
            pastRecords.Select(AppointmentMapper.ToDto).ToList(),
            unpaidInvoices,
            openTickets,
            unreadNotifications);
    }
}
