import { inRange, nightsOf, type DateLike } from './dates.js';

/**
 * Who a price is for. Customers see the customer rate; agents see the default
 * agent rate unless admin put them on another price level (e.g. Gold).
 */
export type Audience = { kind: 'customer' } | { kind: 'agent'; levelId?: string | null };

export const CUSTOMER: Audience = { kind: 'customer' };

/** A price stored for customers, the default agent level, and any other agent level. */
export interface TieredPrice {
  customer: number;
  agent: number;
  /** Other agent price levels, by level id. */
  levels?: Record<string, number>;
}

export function priceFor(price: TieredPrice, audience: Audience): number {
  if (audience.kind === 'customer') return price.customer;
  const level = audience.levelId ? price.levels?.[audience.levelId] : undefined;
  return level ?? price.agent;
}

/** One season: the full room rate per night in SAR between two dates (inclusive). */
export interface RatePeriod {
  from: DateLike;
  to: DateLike;
  fullRoomSar: TieredPrice;
}

export function rateForNight(periods: RatePeriod[], day: DateLike, audience: Audience): number | undefined {
  const p = periods.find((r) => inRange(day, r.from, r.to));
  return p ? priceFor(p.fullRoomSar, audience) : undefined;
}

export interface StayNightRates {
  nights: { date: string; fullRoomSar: number }[];
  /** Dates with no season rate: the package cannot be published until they are filled. */
  missing: string[];
}

/** Price a stay night by night, so a stay that crosses two seasons uses both rates. */
export function stayNightRates(
  periods: RatePeriod[],
  checkIn: DateLike,
  nights: number,
  audience: Audience,
): StayNightRates {
  const out: StayNightRates = { nights: [], missing: [] };
  for (const date of nightsOf(checkIn, nights)) {
    const r = rateForNight(periods, date, audience);
    if (r === undefined) out.missing.push(date);
    else out.nights.push({ date, fullRoomSar: r });
  }
  return out;
}

export interface Occupancy {
  label: string;
  persons: number;
  /** A sharing occupancy sells single beds; the others sell whole rooms. */
  sharing?: boolean;
  active?: boolean;
}

export interface OccupancyRate {
  label: string;
  persons: number;
  calculation: string;
  perPersonSar: number;
}

/** The live breakdown shown under the full room rate field (spec: Hotel rate entry). */
export function occupancyBreakdown(fullRoomSar: number, occupancies: Occupancy[]): OccupancyRate[] {
  return occupancies
    .filter((o) => o.active !== false && o.persons > 0)
    .map((o) => ({
      label: o.label,
      persons: o.persons,
      calculation: `${fullRoomSar} ÷ ${o.persons}`,
      perPersonSar: fullRoomSar / o.persons,
    }));
}
