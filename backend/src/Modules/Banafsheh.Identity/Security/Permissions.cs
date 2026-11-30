using OrchardCore.Security;
using OrchardCore.Security.Permissions;
using Banafsheh.Shared;
using OrchardCore;

namespace Banafsheh.Identity.Security;

/// <summary>
/// Permissions exposed by the Banafsheh.Identity module.
/// </summary>
public sealed class Permissions : IPermissionProvider
{
    public static readonly Permission AccessPatientPanel =
        new("AccessPatientPanel", "Access the patient panel (own appointments, tickets, invoices, profile)");

    public static readonly Permission ManageBanafshehIdentity =
        new("ManageBanafshehIdentity", "Manage Banafsheh identity (patient profiles, verification, roles)");

    private readonly IEnumerable<Permission> _allPermissions =
    [
        AccessPatientPanel,
        ManageBanafshehIdentity,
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
            Permissions = [ManageBanafshehIdentity],
        },
        new PermissionStereotype
        {
            Name = ClinicConstants.Roles.Patient,
            Permissions = [AccessPatientPanel],
        },
    ];
}
