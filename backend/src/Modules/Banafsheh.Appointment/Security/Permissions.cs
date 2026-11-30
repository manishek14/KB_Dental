using Banafsheh.Shared;
using OrchardCore;
using OrchardCore.Security.Permissions;

namespace Banafsheh.Appointment.Security;

/// <summary>
/// Permissions exposed by the Banafsheh.Appointment module.
/// </summary>
public sealed class Permissions : IPermissionProvider
{
    public static readonly Permission ManageAppointments =
        new("ManageAppointments", "Manage clinic appointments (view all, confirm, change status, cancel)");

    private readonly IEnumerable<Permission> _allPermissions =
    [
        ManageAppointments,
    ];

    public Task<IEnumerable<Permission>> GetPermissionsAsync()
        => Task.FromResult(_allPermissions);

    public IEnumerable<PermissionStereotype> GetDefaultStereotypes() =>
    [
        new PermissionStereotype
        {
            Name = OrchardCoreConstants.Roles.Administrator,
            Permissions = _allPermissions,
        },
        new PermissionStereotype
        {
            Name = ClinicConstants.Roles.SuperAdmin,
            Permissions = _allPermissions,
        },
        new PermissionStereotype
        {
            Name = ClinicConstants.Roles.Admin,
            Permissions = [ManageAppointments],
        },
    ];
}
