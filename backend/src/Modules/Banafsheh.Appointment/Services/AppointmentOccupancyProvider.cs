using Banafsheh.Appointment.Indexes;
using Banafsheh.Appointment.Models;
using Banafsheh.Shared;
using Banafsheh.Shared.Abstractions;
using YesSql;

namespace Banafsheh.Appointment.Services;

/// <summary>
/// Reports the time ranges of ACTIVE appointments (Pending / Confirmed) per doctor
/// and clinic local date. Consumed by Banafsheh.Clinic's slot engine so that
/// availability and double-booking prevention also account for appointment records
/// that have no matching TimeSlotRecord (e.g. seeded or imported data).
/// </summary>
public class AppointmentOccupancyProvider : IAppointmentOccupancyProvider
{
    private readonly ISession _session;

    public AppointmentOccupancyProvider(ISession session)
    {
        _session = session;
    }

    public async Task<IReadOnlyList<(int StartMinutes, int EndMinutes)>> GetActiveIntervalsAsync(
        string doctorUserId, string dateKey)
    {
        if (string.IsNullOrWhiteSpace(doctorUserId) || string.IsNullOrWhiteSpace(dateKey))
        {
            return [];
        }

        // YesSql-translatable predicate (Contains over a local collection is not
        // supported by the default query provider).
        var records = await _session
            .Query<AppointmentRecord, AppointmentIndex>(x =>
                x.DoctorUserId == doctorUserId &&
                (x.Status == ClinicConstants.AppointmentStatuses.Pending ||
                 x.Status == ClinicConstants.AppointmentStatuses.Confirmed))
            .ListAsync();

        // Filter to the requested clinic-local date and convert to minutes offsets.
        var tz = AppointmentMapper.ClinicTimeZone;
        var intervals = new List<(int Start, int End)>();

        foreach (var record in records)
        {
            var localStart = TimeZoneInfo.ConvertTimeFromUtc(
                DateTime.SpecifyKind(record.StartTime, DateTimeKind.Utc), tz);
            var localEnd = TimeZoneInfo.ConvertTimeFromUtc(
                DateTime.SpecifyKind(record.EndTime, DateTimeKind.Utc), tz);

            if (localStart.ToString("yyyy-MM-dd") != dateKey)
            {
                continue;
            }

            var start = (int)localStart.TimeOfDay.TotalMinutes;
            var end = (int)localEnd.TimeOfDay.TotalMinutes;
            if (end > start)
            {
                intervals.Add((start, end));
            }
        }

        return intervals;
    }
}
