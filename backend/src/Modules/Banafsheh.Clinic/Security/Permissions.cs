using Banafsheh.Shared;
using OrchardCore.Security;
using OrchardCore.Security.Permissions;
using OrchardCore;

namespace Banafsheh.Clinic.Security;

/// <summary>
/// Permissions exposed by the Banafsheh.Clinic module.
/// </summary>
public sealed class Permissions : IPermissionProvider
{
    public static readonly Permission ManageClinic =
        new("ManageClinic", "Manage clinic services, doctors and working hours");

    private readonly IEnumerable<Permission> _allPermissions = [ManageClinic];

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
            Permissions = _allPermissions,
        },
    ];
}
