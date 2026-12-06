using Banafsheh.Appointment.Models;
using Banafsheh.Shared;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using OrchardCore.ContentManagement;
using OrchardCore.ContentManagement.Records;
using OrchardCore.Modules;
using OrchardCore.Users;
using System.Globalization;
using System.Text.Json.Nodes;
using YesSql;
namespace Banafsheh.Appointment.Services;

/// <summary>
/// Seeds demo appointments for the demo patient account (Banafsheh.Identity
/// IdentitySeeder: "patient.demo") so the booking flow, patient panel and the
/// staff listing can be exercised end-to-end right after setup. Idempotent:
/// skipped as soon as the demo patient has any appointment.
/// </summary>
public class AppointmentSeeder : IModularTenantEvents
{
    // Mirrors Banafsheh.Identity.Services.IdentitySeeder constants (kept local to
    // avoid a cross-module project reference between the two modules).
    public const string DemoUserName = "patient.demo";
    public const string DemoPhone = "09123456789";
    public const string DoctorUserName = "dr.negar";

    private readonly ISession _session;
    private readonly UserManager<IUser> _userManager;
    private readonly ILogger<AppointmentSeeder> _logger;
    private readonly bool _demoSeedingEnabled;

    public AppointmentSeeder(
        ISession session,
        UserManager<IUser> userManager,
        Microsoft.Extensions.Configuration.IConfiguration configuration,
        Microsoft.Extensions.Hosting.IHostEnvironment environment,
        ILogger<AppointmentSeeder> logger)
    {
        _session = session;
        _userManager = userManager;
        _logger = logger;

        // Demo bookings must never reach production: enabled only in
        // Development unless Banafsheh__Seeding__DemoData=true overrides it.
        _demoSeedingEnabled = DemoSeedGuard.IsEnabled(configuration, environment);
    }

    public Task ActivatingAsync() => Task.CompletedTask;

    public Task TerminatingAsync() => Task.CompletedTask;

    public Task TerminatedAsync() => Task.CompletedTask;

    public Task RemovingAsync(OrchardCore.Environment.Shell.Removing.ShellRemovingContext context) => Task.CompletedTask;

    public async Task ActivatedAsync()
    {
        try
        {
            if (!_demoSeedingEnabled)
            {
                _logger.LogInformation("Demo appointment seeding disabled (environment or Banafsheh__Seeding__DemoData=false).");
                return;
            }

            var patient = await _userManager.FindByNameAsync(DemoUserName);
            var doctor = await _userManager.FindByNameAsync(DoctorUserName);
            if (patient is null || doctor is null)
            {
                // IdentitySeeder / ClinicContentSeeder run on the same activation;
                // the missing account is created there and we seed next activation.
                return;
            }

            var patientUserId = (patient as OrchardCore.Users.Models.User)?.UserId ?? patient.UserName;
            var doctorUserId = (doctor as OrchardCore.Users.Models.User)?.UserId ?? doctor.UserName;

            var existing = await _session.Query<AppointmentRecord, Indexes.AppointmentIndex>()
                .Where(x => x.PatientUserId == patientUserId).CountAsync();
            if (existing > 0)
            {
                return;
            }

            var services = (await _session.Query<ContentItem, ContentItemIndex>(x =>
                    x.ContentType == ClinicConstants.ContentTypes.Service && x.Latest)
                .ListAsync())
                .OrderBy(item => item.ContentItemId)
                .ToList();

            var service = services.FirstOrDefault() ?? null;
            if (service is null)
            {
                return; // ClinicContentSeeder will create services; retry next activation.
            }

            var serviceName = service.DisplayText ?? string.Empty;
            var serviceId = service.ContentItemId;
            var (duration, price) = ReadServicePart(service);
            var second = services.Skip(1).FirstOrDefault() ?? service;
            var (secondDuration, secondPrice) = second.ContentItemId == serviceId
                ? (duration, price)
                : ReadServicePart(second);

            var todayLocal = TimeZoneInfo.ConvertTime(DateTime.UtcNow, AppointmentMapper.ClinicTimeZone).Date;
            var now = DateTime.UtcNow;

            // Pending — tomorrow 10:00 clinic time.
            Save(new AppointmentRecord
            {
                AppointmentId = Guid.NewGuid().ToString("N"),
                PatientUserId = patientUserId,
                PatientName = "بیمار نمونه",
                PatientPhone = DemoPhone,
                DoctorUserId = doctorUserId,
                ServiceId = serviceId,
                ServiceName = serviceName,
                StartTime = AppointmentMapper.ToUtc(todayLocal.AddDays(1), 600),
                EndTime = AppointmentMapper.ToUtc(todayLocal.AddDays(1), 600 + duration),
                Status = ClinicConstants.AppointmentStatuses.Pending,
                Price = price,
                Source = AppointmentService.SourcePatient,
                CreatedAtUtc = now,
            });

            // Confirmed — in two days 11:30 clinic time.
            Save(new AppointmentRecord
            {
                AppointmentId = Guid.NewGuid().ToString("N"),
                PatientUserId = patientUserId,
                PatientName = "بیمار نمونه",
                PatientPhone = DemoPhone,
                DoctorUserId = doctorUserId,
                ServiceId = second.ContentItemId,
                ServiceName = second.DisplayText ?? string.Empty,
                StartTime = AppointmentMapper.ToUtc(todayLocal.AddDays(2), 690),
                EndTime = AppointmentMapper.ToUtc(todayLocal.AddDays(2), 690 + secondDuration),
                Status = ClinicConstants.AppointmentStatuses.Confirmed,
                Price = secondPrice,
                Source = AppointmentService.SourcePatient,
                CreatedAtUtc = now,
                UpdatedAtUtc = now,
            });

            // Completed — two days ago 09:00 clinic time.
            Save(new AppointmentRecord
            {
                AppointmentId = Guid.NewGuid().ToString("N"),
                PatientUserId = patientUserId,
                PatientName = "بیمار نمونه",
                PatientPhone = DemoPhone,
                DoctorUserId = doctorUserId,
                ServiceId = serviceId,
                ServiceName = serviceName,
                StartTime = AppointmentMapper.ToUtc(todayLocal.AddDays(-2), 540),
                EndTime = AppointmentMapper.ToUtc(todayLocal.AddDays(-2), 540 + duration),
                Status = ClinicConstants.AppointmentStatuses.Completed,
                Price = price,
                Source = AppointmentService.SourcePatient,
                CreatedAtUtc = now.AddDays(-2),
            });

            // Cancelled by the patient — yesterday 14:00 clinic time, with the
            // 15% penalty / 85% refund policy applied (demonstrates the rules).
            const decimal cancelledPrice = 950_000m;
            var penalty = Math.Round(cancelledPrice * ClinicConstants.CancellationPolicy.PenaltyPercent / 100m, 2);
            Save(new AppointmentRecord
            {
                AppointmentId = Guid.NewGuid().ToString("N"),
                PatientUserId = patientUserId,
                PatientName = "بیمار نمونه",
                PatientPhone = DemoPhone,
                DoctorUserId = doctorUserId,
                ServiceId = second.ContentItemId,
                ServiceName = second.DisplayText ?? string.Empty,
                StartTime = AppointmentMapper.ToUtc(todayLocal.AddDays(-1), 840),
                EndTime = AppointmentMapper.ToUtc(todayLocal.AddDays(-1), 840 + secondDuration),
                Status = ClinicConstants.AppointmentStatuses.CancelledByPatient,
                Price = cancelledPrice,
                PenaltyAmount = penalty,
                RefundAmount = cancelledPrice - penalty,
                CancelledAtUtc = now.AddDays(-1),
                CancellationReason = "برنامه بیمار تغییر کرد",
                Source = AppointmentService.SourcePatient,
                CreatedAtUtc = now.AddDays(-1),
            });

            await _session.SaveChangesAsync();
            _logger.LogInformation("Seeded 4 demo appointments for {UserName}", DemoUserName);
        }
        catch (Exception ex)
        {
            // Seeding must never break shell activation; the next activation retries.
            _logger.LogError(ex, "Banafsheh.Appointment demo seeding failed; will retry on next activation.");
        }
    }

    private void Save(AppointmentRecord record) => _session.SaveAsync(record);

    private static (int DurationMinutes, decimal Price) ReadServicePart(ContentItem item)
    {
        var part = item.Content?["ServicePart"]?.AsObject();

        var duration = 30;
        var durationText = part?["DurationMinutes"]?["Value"]?.ToString();
        if (int.TryParse(durationText, NumberStyles.Any, CultureInfo.InvariantCulture, out int parsedDuration))
        {
            duration = parsedDuration;
        }

        var price = 0m;
        var priceText = part?["Price"]?["Value"]?.ToString();
        if (decimal.TryParse(priceText, NumberStyles.Any, CultureInfo.InvariantCulture, out decimal parsedPrice))
        {
            price = parsedPrice;
        }

        return (duration, price);
    }
}
