/**
 * Shared types for the Banafsheh patient panel API.
 */

export type PanelAppointmentStatus =
  | "confirmed"
  | "pending_payment"
  | "completed"
  | "cancelled";

export type PanelInvoiceStatus = "unpaid" | "paid";

export type PanelSessionStatus = "done" | "upcoming" | "planned";

export interface PanelProfileData {
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  birthDate: string;
  loyaltyPoints: number;
}

export interface PanelAppointmentData {
  id: string;
  code: string;
  service: string;
  doctor: string;
  /** ISO datetime string */
  startAt: string;
  durationMin: number;
  price: number | null;
  status: PanelAppointmentStatus;
}

export interface PanelInvoiceData {
  id: string;
  code: string;
  title: string;
  amount: number;
  /** ISO datetime string or null */
  dueAt: string | null;
  /** ISO datetime string or null */
  paidAt: string | null;
  status: PanelInvoiceStatus;
}

export interface PanelMessageData {
  id: string;
  subject: string;
  body: string;
  sender: string;
  isRead: boolean;
  /** ISO datetime string */
  createdAt: string;
}

export interface PanelSessionData {
  id: string;
  planTitle: string;
  number: number;
  title: string;
  status: PanelSessionStatus;
  startAt: string | null;
  note: string | null;
}

export interface PanelSettingsData {
  smsReminder: boolean;
  emailNotices: boolean;
  darkMode: boolean;
}

export interface PanelClinicData {
  phone: string;
  emergencyPhone: string;
  address: string;
  hours: string;
}

export interface PanelOverview {
  profile: PanelProfileData;
  appointments: PanelAppointmentData[];
  invoices: PanelInvoiceData[];
  messages: PanelMessageData[];
  sessions: PanelSessionData[];
  settings: PanelSettingsData;
  clinic: PanelClinicData;
  /** Where the appointment list came from — lets the UI separate an EMPTY
   *  list from a BACKEND OUTAGE instead of showing one generic state. */
  meta: {
    appointmentsSource: "orchard" | "demo" | "empty";
  };
}

export type PanelAction =
  | { type: "message.read"; id: string }
  | { type: "invoice.pay"; id: string }
  | { type: "appointment.cancel"; id: string }
  | { type: "settings.update"; smsReminder?: boolean; emailNotices?: boolean }
  | { type: "profile.update"; fullName: string; email: string };
