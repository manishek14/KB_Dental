using Banafsheh.Shared;
using OrchardCore;
using OrchardCore.Security;
using OrchardCore.Security.Permissions;

namespace Banafsheh.Support.Security;

/// <summary>
/// Permissions exposed by the Banafsheh.Support module.
/// </summary>
public sealed class Permissions : IPermissionProvider
{
    public static readonly Permission ManageSupportTickets =
        new("ManageSupportTickets", "Manage clinic support tickets and reply to patients");

    private readonly IEnumerable<Permission> _allPermissions =
    [
        ManageSupportTickets,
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
            Permissions = [ManageSupportTickets],
        },
    ];
}
