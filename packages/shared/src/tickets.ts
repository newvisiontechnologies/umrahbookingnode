import { daysBetween } from './dates.js';
import { MIN_SEAT_HOLD_HOURS } from './constants.js';

export interface TicketLeg {
  direction: 'out' | 'return';
  flightNo: string;
  from: string;
  to: string;
  departAt: string | Date;
  arriveAt: string | Date;
}

const SAUDI_AIRPORTS = new Set(['JED', 'MED', 'RUH', 'DMM', 'TIF', 'TUU', 'AHB', 'GIZ', 'YNB', 'ELQ', 'HAS', 'ULH']);

/** UTC offset in hours at an airport: Saudi Arabia +3, Pakistan +5 (neither uses daylight saving). */
export function airportUtcOffset(airport: string): number {
  return SAUDI_AIRPORTS.has(airport.toUpperCase()) ? 3 : 5;
}

/** Calendar day of a flight time as seen at that airport (an early-morning ISB flight stays on its own date). */
export function localDay(at: string | Date, airport: string): string {
  const t = new Date(at).getTime() + airportUtcOffset(airport) * 3_600_000;
  return new Date(t).toISOString().slice(0, 10);
}

function legsOf(legs: TicketLeg[], direction: TicketLeg['direction']) {
  return legs
    .filter((l) => l.direction === direction)
    .sort((a, b) => new Date(a.departAt).getTime() - new Date(b.departAt).getTime());
}

/** Summary filled automatically on Create Package from the chosen group ticket. */
export function ticketSummary(legs: TicketLeg[]) {
  const out = legsOf(legs, 'out');
  const back = legsOf(legs, 'return');
  if (!out.length || !back.length) throw new Error('A group ticket needs outbound and return legs');
  const first = out[0]!;
  const arrival = out[out.length - 1]!;
  const homeLeg = back[0]!;
  const lastBack = back[back.length - 1]!;
  const departDate = localDay(first.departAt, first.from);
  const arrivalDate = localDay(arrival.arriveAt, arrival.to);
  const returnDate = localDay(homeLeg.departAt, homeLeg.from);
  const homeDate = localDay(lastBack.arriveAt, lastBack.to);
  return {
    departureCity: first.from,
    arrivalCity: arrival.to,
    departDate,
    arrivalDate,
    returnDate,
    homeDate,
    /** e.g. 15 days: departure day to arrival-home day, both counted. */
    durationDays: daysBetween(departDate, homeDate) + 1,
    /** Nights for hotels: from landing in Saudi Arabia to the return flight. */
    hotelNights: Math.max(0, daysBetween(arrivalDate, returnDate)),
    sector: [first.from, ...out.map((l) => l.to)].join('-'),
    direct: out.length === 1,
  };
}

/** When a held seat is released if no receipt arrives. */
export function seatHoldUntil(from: Date, holdHours: number, maxHoldHours: number): Date {
  const hours = Math.min(Math.max(holdHours, MIN_SEAT_HOLD_HOURS), Math.max(maxHoldHours, MIN_SEAT_HOLD_HOURS));
  return new Date(from.getTime() + hours * 3_600_000);
}
