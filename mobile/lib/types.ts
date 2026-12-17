export interface RateCard { key: string; label: string; persons: number; pricePkr: number }
export interface Photo { url: string; alt?: string }
export interface Hotel {
  _id: string; name: string; slug: string; city: 'makkah' | 'madinah'; stars?: number; distanceM?: number; shuttle?: boolean;
  photos?: Photo[]; shortDescription?: string; description?: string; facilities?: string[]; address?: string; fromPkr?: number;
}
export interface Package {
  _id: string; title: string; slug: string; category: string; durationDays?: number; departureCity?: string; departDate?: string;
  images?: Photo[]; inclusions?: string[]; visaType?: string;
  stays: { order: number; city: string; nights: number; hotel: Hotel }[];
  prices?: { rateCards?: RateCard[]; publicRateCards?: RateCard[]; fromPkr?: number };
}
export interface Ticket {
  _id: string; sector: string; durationDays: number; seatsLeft: number; baggage?: string; departAt: string;
  airline: { name: string; code: string; logo?: string };
  legs: { direction: 'out' | 'return'; flightNo: string; from: string; to: string; departAt: string; arriveAt: string }[];
  fares: { adult: number; child: number; infant: number };
}
export interface Counts { adults: number; childrenWithBed: number; childrenNoBed: number; infants: number }
export const TWO_ADULTS: Counts = { adults: 2, childrenWithBed: 0, childrenNoBed: 0, infants: 0 };
export interface Me { id: string; name: string; mobile: string; email?: string; type: 'customer' | 'agent' | 'staff' | 'vendor' }
