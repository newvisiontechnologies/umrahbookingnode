/** Fixed lists and statuses from the portal specification. */

export const CITIES = ['makkah', 'madinah'] as const;
export type City = (typeof CITIES)[number];

export const PASSENGER_TYPES = ['adult', 'child', 'infant'] as const;
export type PassengerType = (typeof PASSENGER_TYPES)[number];

export const VISA_TYPES = ['with_bus', 'without_bus'] as const;
export type VisaType = (typeof VISA_TYPES)[number];

export const TRANSPORT_ROUTES = [
  'JED-MAK',
  'MAK-MED',
  'MED-MAK',
  'MAK-JED',
  'MEDAIR-MEDHOTEL',
  'MEDHOTEL-MEDAIR',
  'ZIYARAT-MAK',
  'ZIYARAT-MED',
] as const;
export type TransportRoute = (typeof TRANSPORT_ROUTES)[number];

export const TRANSPORT_ROUTE_LABELS: Record<TransportRoute, string> = {
  'JED-MAK': 'Jeddah to Makkah',
  'MAK-MED': 'Makkah to Madinah',
  'MED-MAK': 'Madinah to Makkah',
  'MAK-JED': 'Makkah to Jeddah',
  'MEDAIR-MEDHOTEL': 'Madinah airport to Madinah hotel',
  'MEDHOTEL-MEDAIR': 'Madinah hotel to Madinah airport',
  'ZIYARAT-MAK': 'Ziyarat Makkah',
  'ZIYARAT-MED': 'Ziyarat Madinah',
};

export const BOOKING_TYPES = ['package', 'hotel', 'ticket', 'custom'] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];

export const BOOKING_STATUSES = [
  'pending',
  'accepted',
  'confirmed',
  'voucher_issued',
  'completed',
  'rejected',
  'cancelled',
  'expired',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ['uploaded', 'verified', 'rejected'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const VISA_STATUSES = ['not_applied', 'applied', 'issued', 'rejected'] as const;
export type VisaStatus = (typeof VISA_STATUSES)[number];

export const VOUCHER_STATUSES = ['draft', 'issued', 'reissued'] as const;
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number];

export const AGENT_STATUSES = ['pending', 'approved', 'rejected', 'blocked'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const HAJJ_STATUSES = ['new', 'contacted', 'documents_received', 'confirmed', 'cancelled'] as const;
export type HajjStatus = (typeof HAJJ_STATUSES)[number];

export const SEAT_HOLD_STATUSES = ['held', 'sold', 'released'] as const;
export type SeatHoldStatus = (typeof SEAT_HOLD_STATUSES)[number];

export const USER_TYPES = ['customer', 'agent', 'vendor', 'staff'] as const;
export type UserType = (typeof USER_TYPES)[number];

export const STAFF_ROLES = ['super_admin', 'sales', 'accounts', 'operations', 'content'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Minimum ticket seat hold, in hours. Admin sets the maximum. */
export const MIN_SEAT_HOLD_HOURS = 2;

/** Default occupancy options for a new hotel. */
export const DEFAULT_OCCUPANCIES = [
  { label: '5 Sharing', persons: 5, sharing: true },
  { label: 'Quad', persons: 4, sharing: false },
  { label: 'Triple', persons: 3, sharing: false },
  { label: 'Double', persons: 2, sharing: false },
] as const;

/** The four rate cards shown on quotes and package pages. */
export const RATE_CARD_OCCUPANCIES = [
  { key: 'sharing', label: 'Sharing', persons: 5 },
  { key: 'quad', label: 'Quad', persons: 4 },
  { key: 'triple', label: 'Triple', persons: 3 },
  { key: 'double', label: 'Double', persons: 2 },
] as const;
export type RateCardKey = (typeof RATE_CARD_OCCUPANCIES)[number]['key'];

export const DEFAULT_SETTINGS = {
  sarToPkr: 75,
  roundingPkr: 100,
  minAdvancePercent: 30,
  standardAdvancePercent: 50,
  maxSeatHoldHours: 24,
};
