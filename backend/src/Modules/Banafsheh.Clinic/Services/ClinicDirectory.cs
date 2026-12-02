using Banafsheh.Shared.Abstractions;

namespace Banafsheh.Clinic.Services;

/// <summary>
/// Server-side, trust-boundary implementation of <see cref="IClinicDirectory"/>:
/// booking code resolves services and doctors through this class so that client
/// sent names, durations, prices and doctor ids can never be trusted.
/// </summary>
public class ClinicDirectory : IClinicDirectory
{
    private readonly IClinicService _clinicService;

    public ClinicDirectory(IClinicService clinicService)
    {
        _clinicService = clinicService;
    }

    public async Task<ServiceSnapshot?> FindServiceAsync(string contentItemId)
    {
        if (string.IsNullOrWhiteSpace(contentItemId))
        {
            return null;
        }

        var service = await _clinicService.GetServiceAsync(contentItemId);
        if (service is null)
        {
            return null;
        }

        // A bookable service must have a positive duration and a non-negative price.
        var duration = service.DurationMinutes;
        var price = service.Price ?? 0m;
        if (duration is null || duration <= 0 || price < 0)
        {
            return null;
        }

        return new ServiceSnapshot(service.ContentItemId, service.Title, duration, price);
    }

    public async Task<bool> DoctorExistsAsync(string doctorUserId)
    {
        if (string.IsNullOrWhiteSpace(doctorUserId))
        {
            return false;
        }

        var doctors = await _clinicService.GetDoctorsAsync();
        return doctors.Any(d =>
            string.Equals(d.DoctorUserId, doctorUserId, StringComparison.OrdinalIgnoreCase));
    }
}
