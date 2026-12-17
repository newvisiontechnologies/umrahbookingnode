import { daysBetween, toDay } from './dates.js';
import { MIN_SEAT_HOLD_HOURS } from './constants.js';

export interface TicketLeg {
  direction: 'out' | 'return';
  flightNo: string;
  from: string;
  to: string;
  departAt: string | Date;
  arriveAt: string | Date;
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
  const arrivalDate = toDay(arrival.arriveAt);
  const returnDate = toDay(homeLeg.departAt);
  return {
    departureCity: first.from,
    arrivalCity: arrival.to,
    departDate: toDay(first.departAt),
    arrivalDate,
    returnDate,
    homeDate: toDay(lastBack.arriveAt),
    /** e.g. 21 days, from first departure to final arrival home. */
    durationDays: daysBetween(first.departAt, lastBack.arriveAt) + 1,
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
