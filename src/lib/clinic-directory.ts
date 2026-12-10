import {
  byClinicOrder,
  getOrchardDoctorsWithStatus,
  getOrchardServicesWithStatus,
  type OrchardDoctor,
  type OrchardService,
} from "@/lib/api/orchard-server";

/**
 * Site-facing clinic directory (audit §3 single source of truth).
 *
 * Everything the VISITOR sees — public /services and /doctors pages, the home
 * sections and the booking form — resolves through the same Orchard-backed
 * helpers that /api/clinic/services and /api/clinic/doctors proxy, so a
 * service or doctor created/edited/unpublished in the admin panel is reflected
 * everywhere at once and never only in one surface.
 *
 * Every helper is STATUS-AWARE: `status !== 200` means Orchard is
 * unreachable/erroring and `items` is NOT a trustworthy "empty clinic" —
 * callers must render an availability notice instead of a silent empty list.
 */

export interface ClinicServiceItem extends OrchardService {
  /** Booking eligibility mirror of the backend validation. */
  bookable: boolean;
}

export interface ClinicDoctorItem extends OrchardDoctor {
  /** Explicit booking eligibility: a doctor is bookable only with a linked account. */
  bookable: boolean;
}

function toServiceItem(service: OrchardService): ClinicServiceItem {
  // Mirrors ClinicDirectory.FindServiceAsync on the backend: a bookable
  // service needs a positive duration and a non-negative price.
  const duration = service.durationMinutes;
  const price = service.price ?? 0;
  return {
    ...service,
    bookable: duration !== null && duration > 0 && price >= 0,
  };
}

function toDoctorItem(doctor: OrchardDoctor): ClinicDoctorItem {
  // Mirrors the booking flow: slots and working hours are keyed by the linked
  // Orchard account, so a doctor WITHOUT doctorUserId cannot take bookings.
  return { ...doctor, bookable: Boolean(doctor.doctorUserId) };
}

export async function getClinicServices(): Promise<{
  status: number;
  services: ClinicServiceItem[];
}> {
  const { status, services } = await getOrchardServicesWithStatus();
  return {
    status,
    services: status === 200 ? services.map(toServiceItem).sort(byClinicOrder) : [],
  };
}

export async function getClinicDoctors(): Promise<{
  status: number;
  doctors: ClinicDoctorItem[];
}> {
  const { status, doctors } = await getOrchardDoctorsWithStatus();
  return {
    status,
    doctors: status === 200 ? doctors.map(toDoctorItem).sort(byClinicOrder) : [],
  };
}
