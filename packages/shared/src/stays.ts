import { addDays, type DateLike } from './dates.js';
import type { City, TransportRoute } from './constants.js';

export interface StayInput {
  city: City;
  nights: number;
}

export interface ScheduledStay<T extends StayInput = StayInput> {
  stay: T;
  order: number;
  checkIn: string;
  checkOut: string;
}

/** Saudi airport where the group lands, by code. */
export function arrivalCityOf(airport: string): City | undefined {
  const a = airport.toUpperCase();
  if (a === 'JED') return 'makkah';
  if (a === 'MED') return 'madinah';
  return undefined;
}

/**
 * Lay hotel stays one after another (spec: Package creation). The first stay
 * starts on the arrival date; each next stay starts on the previous check-out.
 */
export function scheduleStays<T extends StayInput>(arrivalDate: DateLike, stays: T[], nightsAvailable: number, arrivalAirport?: string) {
  let cursor = addDays(arrivalDate, 0);
  const scheduled: ScheduledStay<T>[] = stays.map((stay, order) => {
    const checkIn = cursor;
    cursor = addDays(checkIn, stay.nights);
    return { stay, order, checkIn, checkOut: cursor };
  });
  const used = stays.reduce((s, x) => s + x.nights, 0);
  const remaining = nightsAvailable - used;
  const warnings: string[] = [];
  const errors: string[] = [];
  if (remaining < 0) errors.push(`${-remaining} more night(s) than the ticket allows`);
  if (stays.some((s) => !Number.isInteger(s.nights) || s.nights < 1)) errors.push('Every stay needs at least 1 night');
  const landCity = arrivalAirport ? arrivalCityOf(arrivalAirport) : undefined;
  if (landCity && stays[0] && stays[0].city !== landCity) {
    warnings.push(`The ticket lands in ${landCity === 'makkah' ? 'Jeddah' : 'Madinah'} but the first stay is in ${stays[0].city === 'makkah' ? 'Makkah' : 'Madinah'}`);
  }
  return { stays: scheduled, used, remaining, warnings, errors, publishable: remaining === 0 && errors.length === 0 };
}

/** Transport routes that follow from the order of the stays. */
export function routesForStays(stays: StayInput[], arrivalAirport = 'JED', returnAirport = 'JED'): TransportRoute[] {
  const routes: TransportRoute[] = [];
  if (!stays.length) return routes;
  const first = stays[0]!.city;
  const arr = arrivalAirport.toUpperCase();
  if (arr === 'JED' && first === 'makkah') routes.push('JED-MAK');
  if (arr === 'MED' && first === 'madinah') routes.push('MEDAIR-MEDHOTEL');
  for (let i = 1; i < stays.length; i++) {
    const a = stays[i - 1]!.city;
    const b = stays[i]!.city;
    if (a === 'makkah' && b === 'madinah') routes.push('MAK-MED');
    if (a === 'madinah' && b === 'makkah') routes.push('MED-MAK');
  }
  const last = stays[stays.length - 1]!.city;
  const ret = returnAirport.toUpperCase();
  if (ret === 'JED' && last === 'makkah') routes.push('MAK-JED');
  if (ret === 'MED' && last === 'madinah') routes.push('MEDHOTEL-MEDAIR');
  return routes;
}
