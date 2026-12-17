import {
  addDays,
  calculatorQuote,
  choiceStayCost,
  routesForStays,
  roomOptions,
  scheduleStays,
  stayNightRates,
  ticketSummary,
  bedPersons,
  priceFor,
  type Audience,
  type CalculatorStay,
  type City,
  type PassengerType,
  type RoomChoice,
  type TransportRoute,
  type Travellers,
  type VisaType,
  type Amount,
  type ByPassenger,
} from '@umrah/shared';
import { ExtraModel, HotelModel, TicketModel, VehicleModel, VisaPriceModel } from '../models/index.js';
import { toTiered } from '../models/common.js';
import { getSettings } from '../models/settings.js';
import { badRequest, notFound } from '../lib/errors.js';
import { ratePeriodsFor, roomConfigOf, validateChoice } from './hotels.js';

export interface QuoteRequest {
  ticketId?: string;
  /** Arrival date when there is no ticket. */
  startDate?: string;
  travellers: Travellers;
  stays: { city: City; hotelId: string; nights: number; choice?: RoomChoice }[];
  transport?: { type: 'bus' | 'private'; vehicleId?: string; routes?: TransportRoute[] };
  extraIds?: string[];
  /** Package bookings fix the visa type; the calculator follows the transport. */
  visaType?: VisaType;
}

export async function visaPrices(visaType: VisaType, audience: Audience): Promise<ByPassenger<Amount>> {
  const rows = await VisaPriceModel.find({ visaType, active: true }).lean();
  const get = (t: PassengerType): Amount => {
    const r = rows.find((x) => x.passengerType === t);
    if (!r) return {};
    const v = priceFor(toTiered(r.price!), audience);
    return r.currency === 'PKR' ? { pkr: v } : { sar: v };
  };
  return { adult: get('adult'), child: get('child'), infant: get('infant') };
}

export function ticketFares(ticket: { fares?: { type: string; price?: unknown }[] | null }, audience: Audience): ByPassenger<number> {
  const f = (t: PassengerType) => {
    const row = ticket.fares?.find((x) => x.type === t);
    return row?.price ? priceFor(toTiered(row.price as never), audience) : 0;
  };
  return { adult: f('adult'), child: f('child'), infant: f('infant') };
}

/**
 * Build a full quote (Umrah Calculator, package booking). Prices are read from
 * the database for the visitor's audience and fed to the shared pricing engine.
 */
export async function buildQuote(req: QuoteRequest, audience: Audience) {
  const settings = await getSettings();
  const t = req.travellers;
  if (t.adults < 1) throw badRequest('At least one adult is needed');

  let arrivalDate = req.startDate;
  let nightsAvailable: number | undefined;
  let arrivalAirport = 'JED';
  let returnAirport = 'JED';
  let fares: ByPassenger<number> | undefined;
  let ticketInfo: ReturnType<typeof ticketSummary> | undefined;
  let ticketDoc;
  if (req.ticketId) {
    ticketDoc = await TicketModel.findById(req.ticketId).populate('airline', 'name code logo').lean();
    if (!ticketDoc || !ticketDoc.active || ticketDoc.status !== 'published') throw notFound('Ticket');
    ticketInfo = ticketSummary(ticketDoc.legs as never);
    arrivalDate = ticketInfo.arrivalDate;
    nightsAvailable = ticketInfo.hotelNights;
    arrivalAirport = ticketInfo.arrivalCity;
    const back = ticketDoc.legs.filter((l) => l.direction === 'return').sort((a, b) => +a.departAt - +b.departAt);
    returnAirport = back[0]?.from ?? 'JED';
    fares = ticketFares(ticketDoc, audience);
  }
  if (!arrivalDate) throw badRequest('Pick a group ticket or a travel date');
  const totalNights = req.stays.reduce((s, x) => s + x.nights, 0);
  const schedule = scheduleStays(arrivalDate, req.stays, nightsAvailable ?? totalNights, arrivalAirport);
  if (schedule.errors.length) throw badRequest(schedule.errors.join('; '));

  const hotelIds = req.stays.map((s) => s.hotelId);
  const hotels = await HotelModel.find({ _id: { $in: hotelIds } }).lean();
  const periods = await ratePeriodsFor(hotelIds);
  const beds = bedPersons(t);
  const missing: string[] = [];

  const stays: (CalculatorStay & { info: Record<string, unknown> })[] = schedule.stays.map((s) => {
    const hotel = hotels.find((h) => String(h._id) === s.stay.hotelId);
    if (!hotel) throw notFound('Hotel');
    if (hotel.city !== s.stay.city) throw badRequest(`${hotel.name} is not in ${s.stay.city}`);
    const cfg = roomConfigOf(hotel);
    const rates = stayNightRates(periods.get(String(hotel._id)) ?? [], s.checkIn, s.stay.nights, audience);
    missing.push(...rates.missing.map((d) => `${hotel.name}: ${d}`));
    if (s.stay.choice && beds > 0) validateChoice(s.stay.choice, beds, cfg, hotel.name);
    const nightRates = rates.nights.map((n) => n.fullRoomSar);
    return {
      nightRates,
      room: cfg,
      choice: s.stay.choice,
      info: {
        order: s.order,
        city: hotel.city,
        hotelId: String(hotel._id),
        hotelName: hotel.name,
        stars: hotel.stars,
        distanceM: hotel.distanceM,
        shuttle: hotel.shuttle,
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        nights: s.stay.nights,
        roomOptions: roomOptions(beds, cfg).map((o) => ({
          ...o,
          totalSar: rates.missing.length ? null : choiceStayCost(o.choice, beds, nightRates, cfg),
        })),
      },
    };
  });
  if (missing.length) throw badRequest('Some hotel nights have no rate yet', { missing });

  // Transport: private transport switches the visa to "without bus".
  const transport = req.transport ?? { type: 'bus' as const };
  const visaType: VisaType = req.visaType ?? (transport.type === 'private' ? 'without_bus' : 'with_bus');
  let vehicleTotalSar = 0;
  let vehicle: { name: string; routes: { route: TransportRoute; sar: number }[] } | undefined;
  if (transport.type === 'private') {
    if (!transport.vehicleId) throw badRequest('Pick a vehicle for private transport');
    const v = await VehicleModel.findById(transport.vehicleId).lean();
    if (!v || !v.active) throw notFound('Vehicle');
    const auto = routesForStays(req.stays, arrivalAirport, returnAirport);
    const routes = [...new Set([...(transport.routes ?? auto)])];
    vehicle = { name: v.name, routes: [] };
    for (const route of routes) {
      const r = v.rates.find((x) => x.route === route);
      if (!r) throw badRequest(`${v.name} has no rate for ${route}`);
      const sar = priceFor(toTiered(r.priceSar as never), audience);
      vehicle.routes.push({ route, sar });
      vehicleTotalSar += sar;
    }
  }

  const extras = req.extraIds?.length ? await ExtraModel.find({ _id: { $in: req.extraIds }, active: true, forCalculator: true }).lean() : [];
  const extrasPerPerson: Amount = {};
  for (const e of extras) {
    const v = priceFor(toTiered(e.price as never), audience);
    if (e.currency === 'PKR') extrasPerPerson.pkr = (extrasPerPerson.pkr ?? 0) + v;
    else extrasPerPerson.sar = (extrasPerPerson.sar ?? 0) + v;
  }

  const visa = await visaPrices(visaType, audience);
  const quote = calculatorQuote({
    travellers: t,
    stays,
    visa,
    ticketPkr: fares,
    extrasPerPerson,
    vehicleTotalSar,
    sarRate: settings.sarToPkr,
    roundingPkr: settings.roundingPkr,
  });

  const lastCheckOut = schedule.stays.at(-1)?.checkOut ?? arrivalDate;
  return {
    sarRate: settings.sarToPkr,
    travelDates: { from: ticketInfo?.departDate ?? arrivalDate, to: ticketInfo?.homeDate ?? lastCheckOut ?? addDays(arrivalDate, totalNights) },
    ticket: ticketDoc ? { id: String(ticketDoc._id), airline: ticketDoc.airline, sector: ticketInfo!.sector, ...ticketInfo } : undefined,
    remainingNights: schedule.remaining,
    warnings: schedule.warnings,
    visaType,
    stays: stays.map((s) => s.info),
    transport: { type: transport.type, vehicle, totalSar: vehicleTotalSar },
    extras: extras.map((e) => ({ id: String(e._id), name: e.name })),
    rateCards: quote.rateCards,
    group: quote.group,
  };
}
