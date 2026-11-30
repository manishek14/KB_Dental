using Banafsheh.Identity.Models;
using YesSql.Indexes;

namespace Banafsheh.Identity.Indexes;

public class PatientProfileIndex : MapIndex
{
    public string UserId { get; set; } = string.Empty;
    public string NormalizedPhoneNumber { get; set; } = string.Empty;
    public bool IsVerified { get; set; }
}

public class RefreshTokenIndex : MapIndex
{
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
}

public class OtpCodeIndex : MapIndex
{
    public string DestinationType { get; set; } = string.Empty;
    public string DestinationValue { get; set; } = string.Empty;
    public string Purpose { get; set; } = string.Empty;
}

public class PatientProfileIndexProvider : IndexProvider<PatientProfileRecord>
{
    public override void Describe(DescribeContext<PatientProfileRecord> context)
    {
        context.For<PatientProfileIndex>()
            .Map(profile => new PatientProfileIndex
            {
                UserId = profile.UserId,
                NormalizedPhoneNumber = profile.NormalizedPhoneNumber,
                IsVerified = profile.IsVerified,
            });
    }
}

public class RefreshTokenIndexProvider : IndexProvider<RefreshTokenRecord>
{
    public override void Describe(DescribeContext<RefreshTokenRecord> context)
    {
        context.For<RefreshTokenIndex>()
            .Map(token => new RefreshTokenIndex
            {
                UserId = token.UserId,
                TokenHash = token.TokenHash,
            });
    }
}

public class OtpCodeIndexProvider : IndexProvider<OtpCodeRecord>
{
    public override void Describe(DescribeContext<OtpCodeRecord> context)
    {
        context.For<OtpCodeIndex>()
            .Map(otp => new OtpCodeIndex
            {
                DestinationType = otp.DestinationType,
                DestinationValue = otp.DestinationValue,
                Purpose = otp.Purpose,
            });
    }
}
