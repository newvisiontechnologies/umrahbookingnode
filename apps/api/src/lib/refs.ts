import crypto from 'node:crypto';

/** Booking reference like UB-27A4F9. */
export function bookingRef(): string {
  return `UB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function otpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function normaliseMobile(m: string): string {
  const d = m.replace(/[^\d+]/g, '');
  if (d.startsWith('+92')) return d;
  if (d.startsWith('0092')) return `+${d.slice(2)}`;
  if (d.startsWith('92')) return `+${d}`;
  if (d.startsWith('03')) return `+92${d.slice(1)}`;
  return d;
}
