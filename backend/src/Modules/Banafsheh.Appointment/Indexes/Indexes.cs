using Banafsheh.Appointment.Models;
using YesSql.Indexes;

namespace Banafsheh.Appointment.Indexes;

public class AppointmentIndex : MapIndex
{
    public string AppointmentId { get; set; } = string.Empty;

    public string? PatientUserId { get; set; }

    public string DoctorUserId { get; set; } = string.Empty;

    public string Status { get; set; } = string.Empty;

    public DateTime StartTime { get; set; }
}

public class AppointmentRequestIndex : MapIndex
{
    public string RequestId { get; set; } = string.Empty;

    public string? PatientUserId { get; set; }
}

public class AppointmentStatusHistoryIndex : MapIndex
{
    public string AppointmentId { get; set; } = string.Empty;
}

public class AppointmentIndexProvider : IndexProvider<AppointmentRecord>
{
    public override void Describe(DescribeContext<AppointmentRecord> context)
    {
        context.For<AppointmentIndex>()
            .Map(appointment => new AppointmentIndex
            {
                AppointmentId = appointment.AppointmentId,
                PatientUserId = appointment.PatientUserId,
                DoctorUserId = appointment.DoctorUserId,
                Status = appointment.Status,
                StartTime = appointment.StartTime,
            });
    }
}

public class AppointmentRequestIndexProvider : IndexProvider<AppointmentRequestRecord>
{
    public override void Describe(DescribeContext<AppointmentRequestRecord> context)
    {
        context.For<AppointmentRequestIndex>()
            .Map(request => new AppointmentRequestIndex
            {
                RequestId = request.RequestId,
                PatientUserId = request.PatientUserId,
            });
    }
}

public class AppointmentStatusHistoryIndexProvider : IndexProvider<AppointmentStatusHistoryRecord>
{
    public override void Describe(DescribeContext<AppointmentStatusHistoryRecord> context)
    {
        context.For<AppointmentStatusHistoryIndex>()
            .Map(history => new AppointmentStatusHistoryIndex
            {
                AppointmentId = history.AppointmentId,
            });
    }
}
