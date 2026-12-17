import type { Types } from 'mongoose';
import {
  checkCustomRooms,
  daysBetween,
  roomOptions,
  stayNightRates,
  type Audience,
  type HotelRoomConfig,
  type RatePeriod,
  type RoomChoice,
} from '@umrah/shared';
import { HotelModel, HotelRateModel } from '../models/index.js';
import { toTiered } from '../models/common.js';
import { badRequest, notFound } from '../lib/errors.js';

type HotelLike = { occupancies?: { persons: number; sharing?: boolean | null; active?: boolean | null }[] | null };

/** Sharing beds and whole-room sizes from the hotel's active occupancy options. */
export function roomConfigOf(hotel: HotelLike): HotelRoomConfig {
  const occ = (hotel.occupancies ?? []).filter((o) => o.active !== false);
  const sharing = occ.find((o) => o.sharing);
  const sizes = [...new Set(occ.map((o) => o.persons).filter((p) => p >= 2))].sort((a, b) => a - b);
  return { sharingPersons: sharing ? sharing.persons : null, roomSizes: sizes };
}

/** Published season rates for some hotels, by hotel id. */
export async function ratePeriodsFor(hotelIds: (string | Types.ObjectId)[]): Promise<Map<string, RatePeriod[]>> {
  const rows = await HotelRateModel.find({ hotel: { $in: hotelIds }, status: { $in: ['published', 'cost_changed'] } }).sort({ from: 1 }).lean();
  const map = new Map<string, RatePeriod[]>();
  for (const r of rows) {
    if (!r.fullRoomSar) continue;
    const key = String(r.hotel);
    const list = map.get(key) ?? [];
    list.push({ from: r.from, to: r.to, fullRoomSar: toTiered(r.fullRoomSar) });
    map.set(key, list);
  }
  return map;
}

/** The rate that applies today (or the next season), for "from SAR … per person" on lists. */
export function currentFullRate(periods: RatePeriod[] | undefined, audience: Audience, today = new Date().toISOString().slice(0, 10)) {
  if (!periods?.length) return undefined;
  const p = periods.find((x) => String(x.from) <= today && String(x.to) >= today) ?? periods.find((x) => String(x.from) > today);
  if (!p) return undefined;
  return audience.kind === 'customer' ? p.fullRoomSar.customer : (audience.levelId && p.fullRoomSar.levels?.[audience.levelId]) || p.fullRoomSar.agent;
}

/** Make sure a room choice is one the hotel offers and that every person gets a bed. */
export function validateChoice(choice: RoomChoice, persons: number, cfg: HotelRoomConfig, hotelName: string) {
  if (choice.kind === 'sharing') {
    if (!cfg.sharingPersons) throw badRequest(`${hotelName} does not offer Sharing`);
    return;
  }
  const r = checkCustomRooms(persons, choice.rooms, cfg);
  if (!r.ok) throw badRequest(`${hotelName}: ${r.error}`);
}

export async function hotelOptions(hotelId: string, checkIn: string, checkOut: string, persons: number, audience: Audience) {
  const hotel = await HotelModel.findById(hotelId).lean();
  if (!hotel || !hotel.showOnWebsite) throw notFound('Hotel');
  const nights = daysBetween(checkIn, checkOut);
  if (nights < 1) throw badRequest('Check-out must be after check-in');
  const cfg = roomConfigOf(hotel);
  const periods = (await ratePeriodsFor([hotel._id])).get(String(hotel._id)) ?? [];
  const rates = stayNightRates(periods, checkIn, nights, audience);
  return { hotel, cfg, nights, rates, options: roomOptions(persons, cfg) };
}
