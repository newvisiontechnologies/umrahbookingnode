export const pkr = (n?: number | null) => (n == null ? '—' : `PKR ${Math.round(n).toLocaleString('en-PK')}`);
export const sar = (n?: number | null) => (n == null ? '—' : `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const cityName = (c: string) => (c === 'makkah' ? 'Makkah' : c === 'madinah' ? 'Madinah' : c);
export const starsLabel = (s?: number | null) => (!s ? 'Economy' : `${s}-star`);
export const distance = (m?: number | null, shuttle?: boolean | null) => (shuttle ? 'Shuttle' : m == null ? '' : m < 1000 ? `${m} m from Haram` : `${(m / 1000).toFixed(1)} km from Haram`);

export function dateTime(d: string | Date) {
  const x = new Date(d);
  return x.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Karachi' });
}
export function date(d?: string | Date | null) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const SAUDI = new Set(['JED', 'MED', 'RUH', 'DMM', 'TIF', 'TUU', 'AHB', 'GIZ', 'YNB']);
/** Flight times are shown in the local time of their airport (Saudi +3, Pakistan +5). */
export function airportTime(at: string | Date, airport: string) {
  return new Date(at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: SAUDI.has(airport) ? 'Asia/Riyadh' : 'Asia/Karachi' });
}
