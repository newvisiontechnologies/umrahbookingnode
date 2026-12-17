import { describe, expect, it } from 'vitest';
import {
  calculatorQuote,
  checkCustomRooms,
  choiceNightCost,
  occupancyBreakdown,
  packageRateCards,
  roomOptions,
  routesForStays,
  scheduleStays,
  seatHoldUntil,
  stayNightRates,
  ticketSummary,
  DEFAULT_OCCUPANCIES,
  CUSTOMER,
  type HotelRoomConfig,
} from './index.js';

const WITH_5: HotelRoomConfig = { sharingPersons: 5, roomSizes: [2, 3, 4, 5] };
const NO_5: HotelRoomConfig = { sharingPersons: null, roomSizes: [2, 3, 4] };

describe('Hotel charge per person (spec table)', () => {
  it('splits a SAR 100 room by persons', () => {
    const rows = occupancyBreakdown(100, [...DEFAULT_OCCUPANCIES]);
    expect(rows.map((r) => r.perPersonSar.toFixed(2))).toEqual(['20.00', '25.00', '33.33', '50.00']);
    expect(rows[0]!.calculation).toBe('100 ÷ 5');
  });
});

describe('Package price example (spec: Package creation)', () => {
  const cards = packageRateCards({
    stays: [{ nightRates: Array(10).fill(100) }, { nightRates: Array(5).fill(80) }],
    visa: { sar: 500 },
    ticketPkr: 150_000,
    sarRate: 75,
  });
  it('matches every row', () => {
    expect(cards.map((c) => [c.key, c.pricePkr])).toEqual([
      ['sharing', 208_500],
      ['quad', 213_800],
      ['triple', 222_500],
      ['double', 240_000],
    ]);
  });
  it('keeps full precision until the end (3 × 33.33 = 100)', () => {
    expect(cards[2]!.perStaySar[0]!.toFixed(2)).toBe('333.33');
  });
});

describe('Room options for any group size (spec examples, SAR 100)', () => {
  const cheapest = (n: number, h: HotelRoomConfig) => roomOptions(n, h).find((o) => o.choice.kind === 'rooms')!;
  const cost = (n: number, h: HotelRoomConfig) => choiceNightCost(cheapest(n, h).choice, n, 100, h);

  it.each([
    [6, 2, 200],
    [7, 2, 200],
    [8, 2, 200],
    [10, 2, 200],
    [15, 3, 300],
  ])('%i persons with 5-bed rooms: %i rooms, SAR %i', (n, rooms, total) => {
    expect(cheapest(n, WITH_5).totalRooms).toBe(rooms);
    expect(cost(n, WITH_5)).toBe(total);
  });

  it.each([
    [10, 3, 300],
    [15, 4, 400],
  ])('%i persons without 5-bed rooms: %i rooms, SAR %i', (n, rooms, total) => {
    expect(cheapest(n, NO_5).totalRooms).toBe(rooms);
    expect(cost(n, NO_5)).toBe(total);
  });

  it('2 persons: only Sharing and Double', () => {
    const opts = roomOptions(2, WITH_5);
    expect(opts.map((o) => o.label)).toEqual(['Sharing (2 beds)', 'Double (full room)']);
    expect(choiceNightCost({ kind: 'sharing' }, 2, 100, WITH_5)).toBe(40);
    expect(choiceNightCost(opts[1]!.choice, 2, 100, WITH_5)).toBe(100);
  });

  it('sharing off: only full rooms', () => {
    expect(roomOptions(2, NO_5).map((o) => o.choice.kind)).toEqual(['rooms']);
  });

  it('1 person: Sharing bed or a full Double', () => {
    expect(roomOptions(1, WITH_5).map((o) => o.label)).toEqual(['Sharing (1 bed)', 'Double (full room)']);
  });

  it('lists at most 5 mixes, fewest rooms first', () => {
    const mixes = roomOptions(20, WITH_5).filter((o) => o.choice.kind === 'rooms');
    expect(mixes.length).toBe(5);
    expect(mixes[0]!.totalRooms).toBe(4);
    for (let i = 1; i < mixes.length; i++) expect(mixes[i]!.totalRooms).toBeGreaterThanOrEqual(mixes[i - 1]!.totalRooms);
  });

  it('choose rooms myself needs a bed for everyone', () => {
    expect(checkCustomRooms(7, [{ size: 4, count: 1 }, { size: 2, count: 1 }], WITH_5).ok).toBe(false);
    expect(checkCustomRooms(7, [{ size: 4, count: 2 }], WITH_5).ok).toBe(true);
  });
});

describe('Seasons are priced night by night', () => {
  const periods = [
    { from: '2027-01-01', to: '2027-01-10', fullRoomSar: { customer: 100, agent: 90, levels: { gold: 85 } } },
    { from: '2027-01-11', to: '2027-01-31', fullRoomSar: { customer: 150, agent: 140 } },
  ];
  it('crosses two periods and reports missing dates', () => {
    const r = stayNightRates(periods, '2027-01-09', 4, CUSTOMER);
    expect(r.nights.map((n) => n.fullRoomSar)).toEqual([100, 100, 150, 150]);
    expect(stayNightRates(periods, '2027-01-30', 3, CUSTOMER).missing).toEqual(['2027-02-01']);
  });
  it('uses agent level prices', () => {
    expect(stayNightRates(periods, '2027-01-01', 1, { kind: 'agent', levelId: 'gold' }).nights[0]!.fullRoomSar).toBe(85);
    expect(stayNightRates(periods, '2027-01-11', 1, { kind: 'agent', levelId: 'gold' }).nights[0]!.fullRoomSar).toBe(140);
  });
});

describe('Tickets and stays', () => {
  const legs = [
    { direction: 'out' as const, flightNo: 'SV727', from: 'ISB', to: 'JED', departAt: '2027-01-05T03:40:00Z', arriveAt: '2027-01-05T07:10:00Z' },
    { direction: 'return' as const, flightNo: 'SV726', from: 'JED', to: 'ISB', departAt: '2027-01-18T18:15:00Z', arriveAt: '2027-01-19T02:30:00Z' },
  ];
  it('works out hotel nights from the ticket', () => {
    const s = ticketSummary(legs);
    expect(s.hotelNights).toBe(13);
    expect(s.arrivalCity).toBe('JED');
    expect(s.direct).toBe(true);
    expect(s.durationDays).toBe(15);
  });
  it('uses the airport local date for early-morning flights', () => {
    const s = ticketSummary([
      { direction: 'out', flightNo: 'PK741', from: 'ISB', to: 'JED', departAt: '2027-01-10T03:40:00+05:00', arriveAt: '2027-01-10T07:10:00+03:00' },
      { direction: 'return', flightNo: 'PK742', from: 'JED', to: 'ISB', departAt: '2027-01-24T18:15:00+03:00', arriveAt: '2027-01-25T01:30:00+05:00' },
    ]);
    expect(s.departDate).toBe('2027-01-10');
    expect(s.hotelNights).toBe(14);
    expect(s.homeDate).toBe('2027-01-25');
  });
  it('schedules Makkah 4 → Madinah 5 → Makkah 4 with 0 remaining', () => {
    const r = scheduleStays('2027-01-05', [
      { city: 'makkah', nights: 4 },
      { city: 'madinah', nights: 5 },
      { city: 'makkah', nights: 4 },
    ], 13, 'JED');
    expect(r.remaining).toBe(0);
    expect(r.publishable).toBe(true);
    expect(r.stays.map((s) => [s.checkIn, s.checkOut])).toEqual([
      ['2027-01-05', '2027-01-09'],
      ['2027-01-09', '2027-01-14'],
      ['2027-01-14', '2027-01-18'],
    ]);
    expect(routesForStays(r.stays.map((s) => s.stay))).toEqual(['JED-MAK', 'MAK-MED', 'MED-MAK', 'MAK-JED']);
  });
  it('warns when the first city does not match the arrival airport, errors on too many nights', () => {
    const r = scheduleStays('2027-01-05', [{ city: 'madinah', nights: 14 }], 13, 'JED');
    expect(r.warnings.length).toBe(1);
    expect(r.errors.length).toBe(1);
    expect(r.publishable).toBe(false);
  });
  it('holds seats at least 2 hours and at most the admin maximum', () => {
    const t0 = new Date('2027-01-01T00:00:00Z');
    expect(seatHoldUntil(t0, 1, 24).toISOString()).toBe('2027-01-01T02:00:00.000Z');
    expect(seatHoldUntil(t0, 48, 24).toISOString()).toBe('2027-01-02T00:00:00.000Z');
  });
});

describe('Calculator group total', () => {
  it('adds hotel, visa, tickets and vehicle for a family', () => {
    const q = calculatorQuote({
      travellers: { adults: 2, childrenWithBed: 0, childrenNoBed: 1, infants: 1 },
      stays: [{ nightRates: [100, 100], room: WITH_5, choice: { kind: 'rooms', rooms: [{ size: 2, count: 1 }] } }],
      visa: { adult: { sar: 500 }, child: { sar: 400 }, infant: { sar: 300 } },
      ticketPkr: { adult: 150_000, child: 120_000, infant: 30_000 },
      vehicleTotalSar: 200,
      sarRate: 75,
    });
    // hotel 200 SAR, visa 1000+400+300 = 1700 SAR, vehicle 200 SAR → 2100 SAR × 75 = 157,500; tickets 450,000
    expect(q.group!.totalPkr).toBe(607_500);
    expect(q.rateCards.length).toBe(4);
  });
});
