using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using Banafsheh.Shared.Abstractions;
using Microsoft.Extensions.Logging;
using YesSql;

namespace Banafsheh.Clinic.Services;

/// <summary>
/// Computes and books time slots from doctor working hours.
/// Slots are materialized as TimeSlotRecord documents when booked, so
/// double-booking is prevented across the whole application.
/// </summary>
public class TimeSlotService : ITimeSlotService
{
    private static readonly TimeZoneInfo ClinicTimeZone = ResolveTimeZone();

    private readonly ISession _session;
    private readonly ILogger<TimeSlotService> _logger;

    public TimeSlotService(ISession session, ILogger<TimeSlotService> logger)
    {
        _session = session;
        _logger = logger;
    }

    public async Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(
        string doctorUserId, DateTime dateLocal, int durationMinutes)
    {
        if (durationMinutes <= 0)
        {
            durationMinutes = 30;
        }

        var dateKey = dateLocal.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var dayOfWeek = (int)dateLocal.DayOfWeek;

        var hours = (await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId && x.DayOfWeek == dayOfWeek && x.IsEnabled)
            .ListAsync())
            .OrderBy(h => h.StartMinutes)
            .ToList();

        var booked = (await _session.Query<TimeSlotRecord, TimeSlotIndex>(x =>
                x.DoctorUserId == doctorUserId && x.Date == dateKey && x.IsBooked)
            .ListAsync())
            .Select(s => (s.StartMinutes, s.EndMinutes))
            .ToList();

        var nowLocal = TimeZoneInfo.ConvertTime(DateTime.UtcNow, ClinicTimeZone);
        var isToday = nowLocal.Date == dateLocal.Date;

        var slots = new List<TimeSlotDto>();

        foreach (var window in hours)
        {
            for (var start = window.StartMinutes; start + durationMinutes <= window.EndMinutes; start += durationMinutes)
            {
                var end = start + durationMinutes;

                if (isToday && end <= nowLocal.Hour * 60 + nowLocal.Minute)
                {
                    continue; // slot already in the past
                }

                var overlaps = booked.Any(b => start < b.EndMinutes && b.StartMinutes < end);
                slots.Add(new TimeSlotDto(dateKey, start, end, Available: !overlaps));
            }
        }

        return slots.OrderBy(s => s.StartMinutes).ToList();
    }

    public async Task<bool> TryBookSlotAsync(
        string doctorUserId, DateTime dateLocal, int startMinutes, int endMinutes, string appointmentId)
    {
        var dateKey = dateLocal.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var dayOfWeek = (int)dateLocal.DayOfWeek;

        // Must fall inside an enabled working-hour window.
        var window = (await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId && x.DayOfWeek == dayOfWeek && x.IsEnabled)
            .ListAsync())
            .Any(h => startMinutes >= h.StartMinutes && endMinutes <= h.EndMinutes);

        if (!window)
        {
            return false;
        }

        // No overlap with already-booked slots.
        var booked = await _session.Query<TimeSlotRecord, TimeSlotIndex>(x =>
                x.DoctorUserId == doctorUserId && x.Date == dateKey && x.IsBooked)
            .ListAsync();

        if (booked.Any(b => startMinutes < b.EndMinutes && b.StartMinutes < endMinutes))
        {
            return false;
        }

        await _session.SaveAsync(new TimeSlotRecord
        {
            DoctorUserId = doctorUserId,
            Date = dateKey,
            StartMinutes = startMinutes,
            EndMinutes = endMinutes,
            IsBooked = true,
            AppointmentId = appointmentId,
            CreatedAtUtc = DateTime.UtcNow,
        });

        await _session.SaveChangesAsync();
        _logger.LogInformation("Booked slot for doctor {DoctorUserId} at {Date} {Start}-{End}", doctorUserId, dateKey, startMinutes, endMinutes);
        return true;
    }

    public async Task ReleaseSlotAsync(string appointmentId)
    {
        var slot = await _session.Query<TimeSlotRecord, TimeSlotIndex>(x =>
                x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();

        if (slot is not null)
        {
            _session.Delete(slot);
            await _session.SaveChangesAsync();
        }
    }

    private static TimeZoneInfo ResolveTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
        }
        catch
        {
            return TimeZoneInfo.Local;
        }
    }
}
