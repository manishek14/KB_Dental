using Banafsheh.Clinic.Models;
using YesSql.Indexes;

namespace Banafsheh.Clinic.Indexes;

public class DoctorWorkingHourIndex : MapIndex
{
    public string DoctorUserId { get; set; } = string.Empty;
    public int DayOfWeek { get; set; }
    public bool IsEnabled { get; set; }
}

public class TimeSlotIndex : MapIndex
{
    public string DoctorUserId { get; set; } = string.Empty;
    public string Date { get; set; } = string.Empty;
    public int StartMinutes { get; set; }
    public bool IsBooked { get; set; }
    public string? AppointmentId { get; set; }
}

public class DoctorWorkingHourIndexProvider : IndexProvider<DoctorWorkingHourRecord>
{
    public override void Describe(DescribeContext<DoctorWorkingHourRecord> context)
    {
        context.For<DoctorWorkingHourIndex>()
            .Map(record => new DoctorWorkingHourIndex
            {
                DoctorUserId = record.DoctorUserId,
                DayOfWeek = record.DayOfWeek,
                IsEnabled = record.IsEnabled,
            });
    }
}

public class TimeSlotIndexProvider : IndexProvider<TimeSlotRecord>
{
    public override void Describe(DescribeContext<TimeSlotRecord> context)
    {
        context.For<TimeSlotIndex>()
            .Map(slot => new TimeSlotIndex
            {
                DoctorUserId = slot.DoctorUserId,
                Date = slot.Date,
                StartMinutes = slot.StartMinutes,
                IsBooked = slot.IsBooked,
                AppointmentId = slot.AppointmentId,
            });
    }
}
