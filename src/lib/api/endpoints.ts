/**
 * API endpoint map of the REAL Orchard Core backend (Banafsheh.* modules).
 * Each key mirrors the exact controller route exposed by the Orchard host
 * (PathBase /orchard), as verified against the live backend.
 *
 *   GET  /api/clinic/services          Banafsheh.Clinic
 *   GET  /api/clinic/doctors           Banafsheh.Clinic
 *   GET  /api/appointments/slots       Banafsheh.Appointment
 *   POST /api/appointments             Banafsheh.Appointment
 *   GET  /api/appointments/mine        Banafsheh.Appointment (JWT)
 *   POST /api/appointments/{id}/cancel Banafsheh.Appointment (JWT)
 *   GET  /api/appointments/all         Banafsheh.Appointment (staff, JWT)
 *   POST /api/appointments/{id}/status Banafsheh.Appointment (staff, JWT)
 *   POST /api/auth/register            Banafsheh.Identity
 *   POST /api/auth/verify-otp          Banafsheh.Identity
 *   POST /api/auth/login               Banafsheh.Identity
 *   POST /api/auth/identify            Banafsheh.Identity
 *   POST /api/auth/otp/send            Banafsheh.Identity
 *   POST /api/auth/refresh             Banafsheh.Identity
 *   POST /api/auth/logout              Banafsheh.Identity
 *   GET  /api/auth/me                  Banafsheh.Identity (JWT)
 */
export const apiEndpoints = {
  auth: {
    login: "auth/login",
    register: "auth/register",
    verifyOtp: "auth/verify-otp",
    identify: "auth/identify",
    otpSend: "auth/otp/send",
    refresh: "auth/refresh",
    logout: "auth/logout",
    me: "auth/me",
  },
  clinic: {
    services: "clinic/services",
    serviceById: (id: string) => `clinic/services/${id}`,
    doctors: "clinic/doctors",
    doctorById: (id: string) => `clinic/doctors/${id}`,
    workingHours: (doctorUserId: string) =>
      `clinic/doctors/${doctorUserId}/working-hours`,
  },
  appointments: {
    create: "appointments",
    legacyCreate: "appointments/request",
    slots: "appointments/slots",
    mine: "appointments/mine",
    byId: (id: string) => `appointments/${id}`,
    cancel: (id: string) => `appointments/${id}/cancel`,
    all: "appointments/all",
    status: (id: string) => `appointments/${id}/status`,
  },
  support: {
    tickets: "support/tickets",
    myTickets: "support/tickets/mine",
    ticketById: (id: string) => `support/tickets/${id}`,
  },
  payment: {
    invoices: "payments/invoices",
    myInvoices: "payments/invoices/mine",
    pay: (invoiceId: string) => `payments/invoices/${invoiceId}/pay`,
  },
} as const;
