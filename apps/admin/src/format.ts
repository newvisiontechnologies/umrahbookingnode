import dayjs from 'dayjs';

export const pkr = (n?: number | null) => (n == null ? '—' : `PKR ${Math.round(n).toLocaleString('en-PK')}`);
export const sar = (n?: number | null) => (n == null ? '—' : `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const day = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY') : '—');
export const dayTime = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY, HH:mm') : '—');
export const city = (c?: string) => (c === 'makkah' ? 'Makkah' : c === 'madinah' ? 'Madinah' : c ?? '');

export const BOOKING_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending', color: 'gold' },
  accepted: { label: 'Accepted · awaiting payment', color: 'blue' },
  confirmed: { label: 'Confirmed', color: 'green' },
  voucher_issued: { label: 'Voucher issued', color: 'cyan' },
  completed: { label: 'Completed', color: 'default' },
  rejected: { label: 'Rejected', color: 'red' },
  cancelled: { label: 'Cancelled', color: 'default' },
  expired: { label: 'Expired', color: 'volcano' },
};
export const PAYMENT_STATUS: Record<string, string> = { uploaded: 'gold', verified: 'green', rejected: 'red' };
export const AGENT_STATUS: Record<string, string> = { pending: 'gold', approved: 'green', rejected: 'red', blocked: 'default' };
export const VISA_STATUS: Record<string, string> = { not_applied: 'default', applied: 'blue', issued: 'green', rejected: 'red' };
