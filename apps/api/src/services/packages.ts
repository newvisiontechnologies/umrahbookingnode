import { packageRateCards, ticketSummary, scheduleStays, stayNightRates, type Audience, type Amount, priceFor } from '@umrah/shared';
import { ExtraModel, HotelModel, PackageModel, PriceLevelModel, TicketModel } from '../models/index.js';
import { getSettings } from '../models/settings.js';
import { toTiered } from '../models/common.js';
import { ratePeriodsFor } from './hotels.js';
import { ticketFares, visaPrices } from './quote.js';

import type { HydratedDocument, InferSchemaType } from 'mongoose';
type PackageDoc = HydratedDocument<InferSchemaType<(typeof PackageModel)['schema']>>;

/**
 * Calculate every price of a package (spec: Package creation). No price per
 * person is ever typed by hand; this runs whenever a source rate changes.
 */
export async function computePackagePrices(pkg: PackageDoc) {
  const settings = await getSettings();
  const ticket = await TicketModel.findById(pkg.ticket).lean();
  if (!ticket) throw new Error('Package ticket not found');
  const info = ticketSummary(ticket.legs as never);
  const schedule = scheduleStays(info.arrivalDate, pkg.stays.map((s) => ({ city: s.city, nights: s.nights })), info.hotelNights, info.arrivalCity);
  const hotelIds = pkg.stays.map((s) => s.hotel);
  const periods = await ratePeriodsFor(hotelIds);
  const hotels = await HotelModel.find({ _id: { $in: hotelIds } }, 'name').lean();
  const extras = pkg.extras?.length ? await ExtraModel.find({ _id: { $in: pkg.extras }, active: true }).lean() : [];

  const missing = new Set<string>();
  const forAudience = async (audience: Audience) => {
    const stays = schedule.stays.map((s, i) => {
      const hotelId = String(pkg.stays[i]!.hotel);
      const r = stayNightRates(periods.get(hotelId) ?? [], s.checkIn, s.stay.nights, audience);
      const name = hotels.find((h) => String(h._id) === hotelId)?.name ?? hotelId;
      r.missing.forEach((d) => missing.add(`${name}: ${d}`));
      return { nightRates: r.nights.map((n) => n.fullRoomSar) };
    });
    const extrasPerPerson: Amount = {};
    for (const e of extras) {
      const v = priceFor(toTiered(e.price as never), audience);
      if (e.currency === 'PKR') extrasPerPerson.pkr = (extrasPerPerson.pkr ?? 0) + v;
      else extrasPerPerson.sar = (extrasPerPerson.sar ?? 0) + v;
    }
    const visa = await visaPrices(pkg.visaType as never, audience);
    return packageRateCards({
      stays,
      visa: visa.adult,
      extrasPerPerson,
      ticketPkr: ticketFares(ticket, audience).adult,
      sarRate: settings.sarToPkr,
      roundingPkr: settings.roundingPkr,
    }).map(({ key, label, persons, pricePkr }) => ({ key, label, persons, pricePkr }));
  };

  const customer = await forAudience({ kind: 'customer' });
  const agent = await forAudience({ kind: 'agent' });
  const levels = new Map<string, Awaited<ReturnType<typeof forAudience>>>();
  for (const lvl of await PriceLevelModel.find({ isDefault: false }).lean()) {
    levels.set(String(lvl._id), await forAudience({ kind: 'agent', levelId: String(lvl._id) }));
  }

  pkg.set({
    departureCity: info.departureCity,
    departDate: info.departDate,
    durationDays: info.durationDays,
    hotelNights: info.hotelNights,
    prices: {
      customer,
      agent,
      levels,
      fromPkr: missing.size ? undefined : Math.min(...customer.map((c) => c.pricePkr)),
      missingDates: [...missing],
      computedAt: new Date(),
    },
  });
  return { schedule, missing: [...missing], ticket: info };
}

/** Refresh every package that could be affected by a change (SAR rate, a hotel, a ticket...). */
export async function refreshPackages(filter: Record<string, unknown> = {}) {
  const pkgs = await PackageModel.find({ status: { $ne: 'hidden' }, ...filter });
  for (const p of pkgs) {
    try {
      await computePackagePrices(p);
      await p.save();
    } catch (e) {
      console.error(`Could not refresh package ${p.slug}:`, (e as Error).message);
    }
  }
  return pkgs.length;
}
