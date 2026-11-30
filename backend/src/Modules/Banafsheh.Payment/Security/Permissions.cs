using Banafsheh.Shared;
using OrchardCore;
using OrchardCore.Security;
using OrchardCore.Security.Permissions;

namespace Banafsheh.Payment.Security;

/// <summary>
/// Permissions exposed by the Banafsheh.Payment module.
/// </summary>
public sealed class Permissions : IPermissionProvider
{
    public static readonly Permission ManageBanafshehPayments =
        new("ManageBanafshehPayments", "Manage clinic invoices and payments");

    private readonly IEnumerable<Permission> _allPermissions =
    [
        ManageBanafshehPayments,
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
            Permissions = [ManageBanafshehPayments],
        },
    ];
}
