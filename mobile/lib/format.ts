export const pkr = (n?: number | null) => (n == null ? '—' : `PKR ${Math.round(n).toLocaleString('en-PK')}`);
export const cityName = (c?: string) => (c === 'makkah' ? 'Makkah' : c === 'madinah' ? 'Madinah' : c ?? '');
export function date(d?: string | Date | null) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
const SAUDI = new Set(['JED', 'MED', 'RUH', 'DMM', 'TIF', 'TUU', 'AHB', 'GIZ', 'YNB']);
/** Flight times in the local time of their airport (Saudi +3, Pakistan +5). */
export function airportTime(at: string, airport: string) {
  const off = SAUDI.has(airport) ? 3 : 5;
  const x = new Date(new Date(at).getTime() + off * 3600_000);
  return x.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
}
export const distance = (m?: number | null, shuttle?: boolean | null) => (shuttle ? 'Shuttle' : m == null ? '' : m < 1000 ? `${m} m from Haram` : `${(m / 1000).toFixed(1)} km from Haram`);
