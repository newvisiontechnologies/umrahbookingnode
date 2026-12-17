import { RATE_CARD_OCCUPANCIES, type RateCardKey } from './constants.js';
import { clean, roundUpPkr } from './money.js';
import { choiceStayCost, type HotelRoomConfig, type RoomChoice } from './roomOptions.js';

/** An amount that may be entered in SAR or PKR (admin enters costs in either). */
export interface Amount {
  sar?: number;
  pkr?: number;
}

export function amountToPkr(a: Amount | undefined, sarRate: number): number {
  if (!a) return 0;
  return (a.sar ?? 0) * sarRate + (a.pkr ?? 0);
}

export interface PricedStay {
  /** Full room rate (SAR) for each night of the stay, already picked by season and audience. */
  nightRates: number[];
}

/** Hotel per person for one stay = Σ nights (full room rate ÷ persons in the room). */
export function stayPerPersonSar(stay: PricedStay, persons: number): number {
  return stay.nightRates.reduce((s, r) => s + r / persons, 0);
}

export interface PackagePriceInput {
  stays: PricedStay[];
  /** Visa for an adult, for the package's visa type. */
  visa: Amount;
  /** Included transport and extras, per person. */
  extrasPerPerson?: Amount;
  /** Adult ticket fare in PKR. */
  ticketPkr: number;
  sarRate: number;
  roundingPkr?: number;
}

export interface RateCard {
  key: RateCardKey;
  label: string;
  persons: number;
  hotelSar: number;
  perStaySar: number[];
  pricePkr: number;
}

/**
 * Price per person for each occupancy (spec: Package creation):
 * hotels per person + visa + extras, converted to PKR, plus ticket, rounded up to 100.
 */
export function packageRateCards(input: PackagePriceInput): RateCard[] {
  return RATE_CARD_OCCUPANCIES.map((occ) => {
    const perStaySar = input.stays.map((s) => stayPerPersonSar(s, occ.persons));
    const hotelSar = perStaySar.reduce((a, b) => a + b, 0);
    const pkr =
      hotelSar * input.sarRate +
      amountToPkr(input.visa, input.sarRate) +
      amountToPkr(input.extrasPerPerson, input.sarRate) +
      input.ticketPkr;
    return {
      key: occ.key,
      label: occ.label,
      persons: occ.persons,
      hotelSar,
      perStaySar,
      pricePkr: roundUpPkr(pkr, input.roundingPkr ?? 100),
    };
  });
}

// ---------------------------------------------------------------- Calculator

export interface Travellers {
  adults: number;
  childrenWithBed: number;
  childrenNoBed: number;
  infants: number;
}

export function bedPersons(t: Travellers): number {
  return t.adults + t.childrenWithBed;
}

export function totalPersons(t: Travellers): number {
  return t.adults + t.childrenWithBed + t.childrenNoBed + t.infants;
}

export interface ByPassenger<T> {
  adult: T;
  child: T;
  infant: T;
}

export interface CalculatorStay extends PricedStay {
  room: HotelRoomConfig;
  /** The group's choice for this stay (Sharing or a full-room mix). */
  choice?: RoomChoice;
}

export interface CalculatorInput {
  travellers: Travellers;
  stays: CalculatorStay[];
  visa: ByPassenger<Amount>;
  ticketPkr?: ByPassenger<number>;
  /** Extras the customer ticked, per person (meals, SIM...). Infants are not charged. */
  extrasPerPerson?: Amount;
  /** Private transport: the vehicle's total for every route ticked, in SAR. */
  vehicleTotalSar?: number;
  sarRate: number;
  roundingPkr?: number;
}

export interface CalculatorQuote {
  rateCards: RateCard[];
  vehiclePkr: number;
  group?: {
    hotelSar: number;
    hotelPkr: number;
    visaPkr: number;
    ticketPkr: number;
    extrasPkr: number;
    vehiclePkr: number;
    totalPkr: number;
  };
}

/** The Umrah Calculator / Umrah Package Quote. */
export function calculatorQuote(input: CalculatorInput): CalculatorQuote {
  const { travellers: t, sarRate } = input;
  const rounding = input.roundingPkr ?? 100;
  const ticket = input.ticketPkr ?? { adult: 0, child: 0, infant: 0 };

  const rateCards = packageRateCards({
    stays: input.stays,
    visa: input.visa.adult,
    extrasPerPerson: input.extrasPerPerson,
    ticketPkr: ticket.adult,
    sarRate,
    roundingPkr: rounding,
  });
  const vehiclePkr = (input.vehicleTotalSar ?? 0) * sarRate;

  const beds = bedPersons(t);
  const allChosen = input.stays.length > 0 && input.stays.every((s) => s.choice);
  if (!allChosen && beds > 0) return { rateCards, vehiclePkr };

  const hotelSar = input.stays.reduce((s, st) => s + (st.choice ? choiceStayCost(st.choice, beds, st.nightRates, st.room) : 0), 0);
  const children = t.childrenWithBed + t.childrenNoBed;
  const visaPkr =
    t.adults * amountToPkr(input.visa.adult, sarRate) +
    children * amountToPkr(input.visa.child, sarRate) +
    t.infants * amountToPkr(input.visa.infant, sarRate);
  const ticketPkr = t.adults * ticket.adult + children * ticket.child + t.infants * ticket.infant;
  const extrasPkr = (t.adults + children) * amountToPkr(input.extrasPerPerson, sarRate);
  const hotelPkr = hotelSar * sarRate;
  const totalPkr = roundUpPkr(hotelPkr + visaPkr + ticketPkr + extrasPkr + vehiclePkr, rounding);
  return {
    rateCards,
    vehiclePkr,
    group: {
      hotelSar: clean(hotelSar, 4),
      hotelPkr: clean(hotelPkr, 2),
      visaPkr: clean(visaPkr, 2),
      ticketPkr,
      extrasPkr: clean(extrasPkr, 2),
      vehiclePkr: clean(vehiclePkr, 2),
      totalPkr,
    },
  };
}

/** Minimum advance to confirm a customer booking. */
export function advanceDue(totalPkr: number, percent: number): number {
  return Math.ceil((totalPkr * percent) / 100);
}
