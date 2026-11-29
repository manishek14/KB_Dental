/**
 * API endpoint map of the Orchard Core backend modules.
 * Each key mirrors a controller route that the corresponding
 * Banafsheh.* module will expose under /api/*.
 */
export const apiEndpoints = {
  auth: {
    login: "identity/auth/login",
    register: "identity/auth/register",
    me: "identity/auth/me",
  },
  clinic: {
    services: "clinic/services",
    doctors: "clinic/doctors",
    schedules: "clinic/schedules",
  },
  appointments: {
    list: "appointment/appointments",
    book: "appointment/appointments",
    byId: (id: string) => `appointment/appointments/${id}`,
    cancel: (id: string) => `appointment/appointments/${id}/cancel`,
  },
  support: {
    tickets: "support/tickets",
    ticketById: (id: string) => `support/tickets/${id}`,
    faq: "support/faq",
  },
  payment: {
    invoices: "payment/invoices",
    pay: (invoiceId: string) => `payment/invoices/${invoiceId}/pay`,
  },
} as const;
