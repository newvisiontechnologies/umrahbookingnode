import type { Types } from 'mongoose';
import { bedPersons, choiceStayCost, nightsOf, type RoomChoice } from '@umrah/shared';
import { BookingModel, HotelModel, HotelRateModel, TicketModel, VendorPaymentModel, VisaPriceModel } from '../models/index.js';
import { roomConfigOf } from './hotels.js';
import { describeRoom } from './text.js';

const LIVE = ['confirmed', 'voucher_issued', 'completed'] as ('confirmed' | 'voucher_issued' | 'completed')[];
type Filter = Record<string, unknown>;

/**
 * Lock the vendor and the vendor's cost on each item of a booking when it is
 * confirmed: that is what we owe the vendor (spec: Vendor ledger) and what the
 * Profit report subtracts.
 */
export async function lockCosts(bookingId: string | Types.ObjectId) {
  const b = await BookingModel.findById(bookingId);
  if (!b) return;
  const t = { adults: b.counts?.adults ?? 0, childrenWithBed: b.counts?.childrenWithBed ?? 0, childrenNoBed: b.counts?.childrenNoBed ?? 0, infants: b.counts?.infants ?? 0 };
  const beds = bedPersons(t);
  const rate = b.sarRate;
  for (const item of b.items) {
    if (item.kind === 'hotel' && item.ref && item.checkIn && item.nights) {
      const nights = nightsOf(item.checkIn, item.nights);
      const rates = await HotelRateModel.find({ hotel: item.ref, vendor: { $ne: null }, status: { $in: ['published', 'cost_changed'] }, from: { $lte: nights.at(-1)! }, to: { $gte: nights[0]! } }).lean();
      const perNight = nights.map((d) => rates.find((r) => r.from <= d && r.to >= d));
      if (perNight.some((r) => !r || r.costSar == null)) continue;
      const hotel = await HotelModel.findById(item.ref, 'occupancies').lean();
      const choice = (item.room as RoomChoice | undefined) ?? { kind: 'sharing' };
      const sar = choiceStayCost(choice, beds, perNight.map((r) => r!.costSar!), roomConfigOf(hotel ?? {}));
      // One vendor per stay: the vendor of the first night (a stay rarely crosses vendors).
      item.vendor = perNight[0]!.vendor as never;
      item.costPkr = Math.round(sar * rate);
    }
    if (item.kind === 'ticket' && item.ref) {
      const tk = await TicketModel.findById(item.ref, 'vendor fares').lean();
      if (!tk?.vendor) continue;
      const cost = (type: string) => tk.fares?.find((f) => f.type === type)?.costPkr ?? 0;
      item.vendor = tk.vendor as never;
      item.costPkr = t.adults * cost('adult') + (t.childrenWithBed + t.childrenNoBed) * cost('child') + t.infants * cost('infant');
    }
    if (item.kind === 'visa') {
      const visaType = item.label === 'without_bus' ? 'without_bus' : 'with_bus';
      const rows = await VisaPriceModel.find({ visaType, active: true, vendor: { $ne: null } }).lean();
      if (!rows.length) continue;
      const c = (type: string) => {
        const r = rows.find((x) => x.passengerType === type);
        if (!r?.cost) return 0;
        return r.currency === 'PKR' ? r.cost : r.cost * rate;
      };
      item.vendor = rows[0]!.vendor as never;
      item.costPkr = Math.round(t.adults * c('adult') + (t.childrenWithBed + t.childrenNoBed) * c('child') + t.infants * c('infant'));
    }
  }
  await b.save();
}

const confirmedAt = (b: { history?: { status?: string | null; at?: Date | null }[] | null; createdAt?: Date | null }) =>
  (b.history?.find((h) => h.status === 'confirmed')?.at ?? b.createdAt ?? new Date()).toISOString().slice(0, 10);

/** Running account for a vendor: owed (cost of confirmed bookings), paid, balance. */
export async function vendorLedger(vendorId: string, from?: string, to?: string) {
  const bookings = await BookingModel.find({ status: { $in: LIVE }, 'items.vendor': vendorId }, 'ref items history createdAt departDate status').lean();
  const payments = await VendorPaymentModel.find({ vendor: vendorId }).sort({ date: 1 }).lean();
  type Line = { date: string; kind: 'owed' | 'paid'; ref: string; detail: string; owedPkr: number; paidPkr: number };
  const lines: Line[] = [];
  for (const b of bookings) {
    for (const i of b.items.filter((x) => String(x.vendor) === vendorId && x.costPkr)) {
      lines.push({ date: confirmedAt(b), kind: 'owed', ref: b.ref, detail: `${i.kind === 'hotel' ? 'Hotel' : i.kind === 'ticket' ? 'Ticket' : 'Visa'}: ${i.label ?? ''}${i.nights ? ` · ${i.nights} nights` : ''}`, owedPkr: i.costPkr!, paidPkr: 0 });
    }
  }
  for (const p of payments) lines.push({ date: p.date, kind: 'paid', ref: p.reference ?? '', detail: `Payment (${p.method.replace('_', ' ')})`, owedPkr: 0, paidPkr: p.amountPkr });
  lines.sort((a, z) => a.date.localeCompare(z.date) || (a.kind === 'owed' ? -1 : 1));
  const before = lines.filter((l) => from && l.date < from);
  const opening = before.reduce((s, l) => s + l.owedPkr - l.paidPkr, 0);
  let running = opening;
  const inRange = lines
    .filter((l) => (!from || l.date >= from) && (!to || l.date <= to))
    .map((l) => ({ ...l, balancePkr: (running += l.owedPkr - l.paidPkr) }));
  const owed = inRange.reduce((s, l) => s + l.owedPkr, 0);
  const paid = inRange.reduce((s, l) => s + l.paidPkr, 0);
  return { openingPkr: opening, owedPkr: owed, paidPkr: paid, balancePkr: opening + owed - paid, lines: inRange, payments };
}

/** Hotel vendors: rooming list per hotel and date range (no selling prices). */
export async function roomingList(vendorId: string, q: { hotel?: string; from?: string; to?: string }) {
  const bookings = await BookingModel.find({ status: { $in: LIVE }, items: { $elemMatch: { vendor: vendorId, kind: 'hotel' } } } as Filter, 'ref travellers counts items').lean();
  const hotelNames = new Map((await HotelModel.find({}, 'name').lean()).map((h) => [String(h._id), h.name]));
  const rows = [];
  for (const b of bookings) {
    for (const i of b.items.filter((x) => x.kind === 'hotel' && String(x.vendor) === vendorId)) {
      if (q.hotel && String(i.ref) !== q.hotel) continue;
      if (q.from && (i.checkOut ?? '') <= q.from) continue;
      if (q.to && (i.checkIn ?? '') > q.to) continue;
      const r = describeRoom(i.room as RoomChoice | undefined);
      rows.push({
        ref: b.ref, hotel: hotelNames.get(String(i.ref)) ?? i.label, guests: b.travellers.map((t) => t.name).join(', ') || '(names to follow)',
        persons: b.travellers.length || (b.counts?.adults ?? 0) + (b.counts?.childrenWithBed ?? 0) + (b.counts?.childrenNoBed ?? 0) + (b.counts?.infants ?? 0),
        roomType: r.type, rooms: r.rooms, checkIn: i.checkIn, checkOut: i.checkOut, nights: i.nights,
      });
    }
  }
  return rows.sort((a, z) => String(a.checkIn).localeCompare(String(z.checkIn)));
}

/** Ticket vendors: passenger name list per ticket. */
export async function passengerList(vendorId: string, q: { ticket?: string }) {
  const bookings = await BookingModel.find({ status: { $in: LIVE }, items: { $elemMatch: { vendor: vendorId, kind: 'ticket' } } } as Filter, 'ref travellers counts items').lean();
  const tickets = new Map((await TicketModel.find({ vendor: vendorId }, 'sector departAt groupRef').lean()).map((t) => [String(t._id), t]));
  const rows = [];
  for (const b of bookings) {
    for (const i of b.items.filter((x) => x.kind === 'ticket' && String(x.vendor) === vendorId)) {
      if (q.ticket && String(i.ref) !== q.ticket) continue;
      const t = tickets.get(String(i.ref));
      const list = b.travellers.length ? b.travellers : [{ name: '(names to follow)', passportNo: '', type: '' }];
      for (const p of list) {
        rows.push({ ref: b.ref, ticket: `${t?.sector ?? i.label}${t?.departAt ? ` · ${t.departAt.toISOString().slice(0, 10)}` : ''}`, name: p.name, passportNo: p.passportNo, type: p.type, seats: i.quantity });
      }
    }
  }
  return rows;
}

/** Visa vendors: travellers who need a visa, with passport details. */
export async function visaList(vendorId: string) {
  const bookings = await BookingModel.find({ status: { $in: LIVE }, items: { $elemMatch: { vendor: vendorId, kind: 'visa' } } } as Filter, 'ref travellers departDate').sort({ departDate: 1 }).lean();
  return bookings.flatMap((b) => b.travellers.map((t) => ({ ref: b.ref, departDate: b.departDate, name: t.name, type: t.type, passportNo: t.passportNo, passportExpiry: t.passportExpiry, visaStatus: t.visaStatus })));
}
