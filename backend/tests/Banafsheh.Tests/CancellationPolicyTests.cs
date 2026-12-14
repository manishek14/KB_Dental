using Banafsheh.Shared;
using Xunit;

namespace Banafsheh.Tests;

/// <summary>
/// Unit tests for THE cancellation policy (ClinicConstants.CancellationPolicy.Evaluate)
/// at the exact minute boundaries mandated by the audit:
/// 59, 60, 1439, 1440 and 1441 minutes before the start time.
/// </summary>
public class CancellationPolicyTests
{
    private const decimal Price = 1_000_000m;
    private const decimal ExpectedPenalty = Price * ClinicConstants.CancellationPolicy.PenaltyPercent / 100m;

    [Theory]
    [InlineData(59)]
    [InlineData(0)]
    [InlineData(-5)]
    public void Patient_Under_60_Minutes_Is_Denied(double minutesUntilStart)
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, minutesUntilStart);

        Assert.False(decision.Allowed);
        Assert.Equal("too_late_to_cancel", decision.DenyReason);
        Assert.Equal(0m, decision.PenaltyPercent);
    }

    [Fact]
    public void Patient_Exactly_60_Minutes_Is_Allowed_With_Penalty()
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, 60);

        Assert.True(decision.Allowed);
        Assert.Null(decision.DenyReason);
        Assert.Equal(ClinicConstants.CancellationPolicy.PenaltyPercent, decision.PenaltyPercent);
    }

    [Theory]
    [InlineData(61)]
    [InlineData(1439)]
    [InlineData(1440)] // exactly 24 hours — still inside the penalty window
    public void Patient_Between_60_Minutes_And_24_Hours_Is_Allowed_With_Penalty(double minutesUntilStart)
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, minutesUntilStart);

        Assert.True(decision.Allowed);
        Assert.Null(decision.DenyReason);
        Assert.Equal(ClinicConstants.CancellationPolicy.PenaltyPercent, decision.PenaltyPercent);
    }

    [Theory]
    [InlineData(1441)] // one minute past 24 hours — penalty-free
    [InlineData(4320)] // 3 days
    public void Patient_Beyond_24_Hours_Is_Allowed_Without_Penalty(double minutesUntilStart)
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, minutesUntilStart);

        Assert.True(decision.Allowed);
        Assert.Null(decision.DenyReason);
        Assert.Equal(0m, decision.PenaltyPercent);
    }

    [Theory]
    [InlineData(59)]   // even inside the no-cancel window…
    [InlineData(0)]    // …or after the start time
    [InlineData(90)]   // inside the penalty window
    [InlineData(1441)] // beyond the penalty window
    public void Staff_Is_Always_Allowed_And_Never_Penalised(double minutesUntilStart)
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: true, minutesUntilStart);

        Assert.True(decision.Allowed);
        Assert.Null(decision.DenyReason);
        Assert.Equal(0m, decision.PenaltyPercent);
    }

    [Fact]
    public void Penalty_Math_15_Percent_Refund_85_Percent()
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, 90);
        var penalty = Math.Round(Price * decision.PenaltyPercent / 100m, 2);
        var refund = Price - penalty;

        Assert.Equal(ExpectedPenalty, penalty);           // 150_000
        Assert.Equal(Price - ExpectedPenalty, refund);    // 850_000
    }

    [Fact]
    public void Free_Service_Produces_Zero_Penalty_And_Zero_Refund()
    {
        var decision = ClinicConstants.CancellationPolicy.Evaluate(isStaff: false, 90);
        var price = 0m;
        var penalty = Math.Round(price * decision.PenaltyPercent / 100m, 2);

        Assert.Equal(0m, penalty);
        Assert.Equal(0m, price - penalty);
    }

    [Fact]
    public void Penalty_Window_Constant_Matches_The_Policy()
    {
        // Guards against someone changing PenaltyWindowHours without revisiting
        // the boundary tests: 24 hours = 1440 minutes.
        Assert.Equal(1440, ClinicConstants.CancellationPolicy.PenaltyWindowHours * 60);
    }
}
