export const STATUS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' | 'blue' }> = {
  pending: { label: 'Waiting for approval', tone: 'amber' },
  accepted: { label: 'Accepted · please pay', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'green' },
  voucher_issued: { label: 'Voucher issued', tone: 'green' },
  completed: { label: 'Completed', tone: 'gray' },
  rejected: { label: 'Rejected', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
  expired: { label: 'Expired', tone: 'amber' },
};
export const VISA: Record<string, string> = { not_applied: 'Not applied', applied: 'Applied', issued: 'Issued', rejected: 'Rejected' };
