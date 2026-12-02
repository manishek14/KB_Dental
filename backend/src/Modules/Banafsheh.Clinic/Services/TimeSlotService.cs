using Banafsheh.Clinic.Indexes;
using Banafsheh.Clinic.Models;
using Banafsheh.Shared.Abstractions;
using Microsoft.Extensions.Logging;
using System.Collections.Concurrent;
using System.Globalization;
using YesSql;

namespace Banafsheh.Clinic.Services;

/// <summary>
/// Computes and books time slots from doctor working hours.
/// Slots are materialized as TimeSlotRecord documents when booked, so
/// double-booking is prevented across the whole application.
///
/// Concurrency: the check-then-act sequence runs inside a per (doctorUserId, date)
/// critical section (SemaphoreSlim map). Orchard runs single-instance with SQLite,
/// so an in-process lock fully serializes competing bookings; when the deployment
/// ever becomes multi-instance, replace it with Orchard's IDistributedLockProvider
/// (OrchardCore.Locking.Distributed.Database feature) — the lock scope key is
/// already namespaced for that. Availability and booking additionally consider the
/// intervals reported by any registered IAppointmentOccupancyProvider, so active
/// appointment records (including seeded ones) always block their ranges even when
/// no slot document exists for them.
/// </summary>
public class TimeSlotService : ITimeSlotService
{
    private static readonly TimeZoneInfo ClinicTimeZone = ResolveTimeZone();

    private readonly ISession _session;
    private readonly ILogger<TimeSlotService> _logger;
    private readonly IEnumerable<IAppointmentOccupancyProvider> _occupancyProviders;

    /// <summary>Per (doctorUserId, date) locks serializing check-then-book sequences.</summary>
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> SlotLocks = new();

    /// <summary>Sanity bounds for a treatment duration requested from the outside.</summary>
    public const int MinSlotDurationMinutes = BookingLimits.MinSlotDurationMinutes;
    public const int MaxSlotDurationMinutes = BookingLimits.MaxSlotDurationMinutes;

    public TimeSlotService(
        ISession session,
        ILogger<TimeSlotService> logger,
        IEnumerable<IAppointmentOccupancyProvider> occupancyProviders)
    {
        _session = session;
        _logger = logger;
        _occupancyProviders = occupancyProviders;
    }

    public async Task<IReadOnlyList<TimeSlotDto>> GetAvailableSlotsAsync(
        string doctorUserId, DateTime dateLocal, int durationMinutes)
    {
        durationMinutes = ClampDuration(durationMinutes);

        var dateKey = dateLocal.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var dayOfWeek = (int)dateLocal.DayOfWeek;

        var hours = (await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId && x.DayOfWeek == dayOfWeek && x.IsEnabled)
            .ListAsync())
            .OrderBy(h => h.StartMinutes)
            .ToList();

        var occupied = await GetOccupiedAsync(doctorUserId, dateKey);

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

                var overlaps = occupied.Any(o => start < o.End && o.Start < end);
                slots.Add(new TimeSlotDto(dateKey, start, end, Available: !overlaps));
            }
        }

        return slots.OrderBy(s => s.StartMinutes).ToList();
    }

    public async Task<bool> TryBookSlotAsync(
        string doctorUserId, DateTime dateLocal, int startMinutes, int endMinutes, string appointmentId)
    {
        var dateKey = dateLocal.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var slotLock = SlotLocks.GetOrAdd($"{doctorUserId}|{dateKey}", _ => new SemaphoreSlim(1, 1));

        await slotLock.WaitAsync();
        try
        {
            var slot = await BuildSlotRecordAsync(doctorUserId, dateKey, dayOfWeek: (int)dateLocal.DayOfWeek,
                startMinutes, endMinutes, appointmentId);
            if (slot is null)
            {
                return false;
            }

            await _session.SaveAsync(slot);
            await _session.SaveChangesAsync();
            _logger.LogInformation(
                "Booked slot for doctor {DoctorUserId} at {Date} {Start}-{End} (appointment {AppointmentId})",
                doctorUserId, dateKey, startMinutes, endMinutes, appointmentId);
            return true;
        }
        finally
        {
            slotLock.Release();
        }
    }

    public async Task<bool> PrepareSlotReleaseAsync(string appointmentId)
    {
        var slot = await FindSlotDocumentAsync(appointmentId);
        if (slot is null)
        {
            return false;
        }

        _session.Delete(slot);
        return true;
    }

    public async Task ReleaseSlotAsync(string appointmentId)
    {
        var slot = await FindSlotDocumentAsync(appointmentId);

        if (slot is not null)
        {
            _session.Delete(slot);
            await _session.SaveChangesAsync();
        }
    }

    // ----- helpers -----

    private async Task<TimeSlotRecord?> FindSlotDocumentAsync(string appointmentId)
    {
        return await _session.Query<TimeSlotRecord, TimeSlotIndex>(x =>
                x.AppointmentId == appointmentId)
            .FirstOrDefaultAsync();
    }

    /// <summary>
    /// Validates a candidate booking under the caller's per (doctor, date) lock and
    /// returns the unsaved TimeSlotRecord, or null when the slot must be rejected
    /// (past date/time, no enabled working-hour window, overlap with booked slots
    /// or active appointments).
    /// </summary>
    private async Task<TimeSlotRecord?> BuildSlotRecordAsync(
        string doctorUserId, string dateKey, int dayOfWeek, int startMinutes, int endMinutes, string appointmentId)
    {
        // Never allow bookings in the past (clinic local time).
        var nowLocal = TimeZoneInfo.ConvertTime(DateTime.UtcNow, ClinicTimeZone);
        var todayKey = nowLocal.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        if (string.CompareOrdinal(dateKey, todayKey) < 0)
        {
            return null;
        }

        if (dateKey == todayKey && endMinutes <= nowLocal.Hour * 60 + nowLocal.Minute)
        {
            return null;
        }

        // Must fall inside an enabled working-hour window.
        var window = (await _session.Query<DoctorWorkingHourRecord, DoctorWorkingHourIndex>(x =>
                x.DoctorUserId == doctorUserId && x.DayOfWeek == dayOfWeek && x.IsEnabled)
            .ListAsync())
            .Any(h => startMinutes >= h.StartMinutes && endMinutes <= h.EndMinutes);

        if (!window)
        {
            return null;
        }

        // No overlap with already-booked slots or active appointments.
        var occupied = await GetOccupiedAsync(doctorUserId, dateKey);
        if (occupied.Any(o => startMinutes < o.End && o.Start < endMinutes))
        {
            return null;
        }

        return new TimeSlotRecord
        {
            DoctorUserId = doctorUserId,
            Date = dateKey,
            StartMinutes = startMinutes,
            EndMinutes = endMinutes,
            IsBooked = true,
            AppointmentId = appointmentId,
            CreatedAtUtc = DateTime.UtcNow,
        };
    }

    /// <summary>
    /// Union of booked TimeSlotRecords and the intervals of active appointments
    /// reported by any IAppointmentOccupancyProvider for this doctor/date.
    /// </summary>
    private async Task<IReadOnlyList<(int Start, int End)>> GetOccupiedAsync(string doctorUserId, string dateKey)
    {
        var occupied = new List<(int Start, int End)>();

        var booked = await _session.Query<TimeSlotRecord, TimeSlotIndex>(x =>
                x.DoctorUserId == doctorUserId && x.Date == dateKey && x.IsBooked)
            .ListAsync();

        occupied.AddRange(booked.Select(s => (s.StartMinutes, s.EndMinutes)));

        foreach (var provider in _occupancyProviders)
        {
            try
            {
                occupied.AddRange(await provider.GetActiveIntervalsAsync(doctorUserId, dateKey));
            }
            catch (Exception ex)
            {
                // Occupancy providers must never break availability; absence of their
                // data is compensated by the slot documents themselves.
                _logger.LogWarning(ex,
                    "Occupancy provider {Provider} failed for doctor {DoctorUserId} on {Date}",
                    provider.GetType().Name, doctorUserId, dateKey);
            }
        }

        return occupied;
    }

    internal static int ClampDuration(int durationMinutes)
        => durationMinutes < MinSlotDurationMinutes ? MinSlotDurationMinutes
         : durationMinutes > MaxSlotDurationMinutes ? MaxSlotDurationMinutes
         : durationMinutes;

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
