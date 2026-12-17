import mongoose, { type ClientSession } from 'mongoose';
import {
  advanceDue,
  bedPersons,
  choiceStayCost,
  daysBetween,
  roundUpPkr,
  seatHoldUntil,
  addDays,
  ticketSummary,
  type Audience,
  type BookingStatus,
  type RoomChoice,
  type Travellers,
} from '@umrah/shared';
import { BookingModel, PackageModel, PaymentModel, SeatHoldModel, TicketModel } from '../models/index.js';
import { getSettings } from '../models/settings.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { bookingRef } from '../lib/refs.js';
import { notify } from '../lib/notify.js';
import type { AuthUser } from '../lib/auth.js';
import { buildQuote, ticketFares, type QuoteRequest } from './quote.js';
import { hotelOptions, validateChoice } from './hotels.js';
import { lockCosts } from './vendors.js';

export interface TravellerInput {
  name: string;
  type: 'adult' | 'child' | 'infant';
  needsBed?: boolean;
  passportNo?: string;
  passportExpiry?: string;
}

export type BookingInput =
  | { type: 'ticket'; ticketId: string; travellers: Travellers }
  | { type: 'hotel'; hotelId: string; checkIn: string; checkOut: string; travellers: Travellers; choice: RoomChoice }
  | { type: 'package'; packageId: string; travellers: Travellers; choice: RoomChoice | RoomChoice[] }
  | ({ type: 'custom' } & QuoteRequest);

export interface BookingExtras {
  contact?: { name?: string; mobile?: string; email?: string };
  travellerList?: TravellerInput[];
  notes?: string;
}

const seatsNeeded = (t: Travellers) => t.adults + t.childrenWithBed + t.childrenNoBed;

async function withTxn<T>(fn: (s: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let out!: T;
    await session.withTransaction(async () => {
      out = await fn(session);
    });
    return out;
  } finally {
    await session.endSession();
  }
}

/** Price the request the same way the website showed it, and lock that price. */
async function priceBooking(input: BookingInput, audience: Audience) {
  const settings = await getSettings();
  const rate = settings.sarToPkr;
  switch (input.type) {
    case 'ticket': {
      const ticket = await TicketModel.findById(input.ticketId).lean();
      if (!ticket || !ticket.active || !['published', 'cost_changed'].includes(ticket.status)) throw notFound('Ticket');
      const f = ticketFares(ticket, audience);
      const t = input.travellers;
      const total = t.adults * f.adult + (t.childrenWithBed + t.childrenNoBed) * f.child + t.infants * f.infant;
      const info = ticketSummary(ticket.legs as never);
      return {
        totalPkr: roundUpPkr(total, settings.roundingPkr),
        ticketId: String(ticket._id),
        departDate: info.departDate,
        items: [{ kind: 'ticket' as const, ref: ticket._id, vendor: ticket.vendor, label: info.sector, quantity: seatsNeeded(t), pricePkr: total }],
      };
    }
    case 'hotel': {
      const beds = bedPersons(input.travellers);
      const o = await hotelOptions(input.hotelId, input.checkIn, input.checkOut, beds, audience);
      if (o.rates.missing.length) throw badRequest('Some nights have no rate yet', { missing: o.rates.missing });
      validateChoice(input.choice, beds, o.cfg, o.hotel.name);
      const sar = choiceStayCost(input.choice, beds, o.rates.nights.map((n) => n.fullRoomSar), o.cfg);
      return {
        totalPkr: roundUpPkr(sar * rate, settings.roundingPkr),
        departDate: input.checkIn,
        items: [{
          kind: 'hotel' as const, ref: o.hotel._id, label: o.hotel.name, order: 0, city: o.hotel.city,
          checkIn: input.checkIn, checkOut: input.checkOut, nights: o.nights, room: input.choice, pricePkr: sar * rate,
        }],
      };
    }
    case 'package': {
      const pkg = await PackageModel.findById(input.packageId).lean();
      if (!pkg || pkg.status !== 'published') throw notFound('Package');
      const choices = Array.isArray(input.choice) ? input.choice : pkg.stays.map(() => input.choice as RoomChoice);
      if (choices.length !== pkg.stays.length) throw badRequest('Pick a room option for every hotel stay');
      const q = await buildQuote(
        {
          ticketId: String(pkg.ticket),
          travellers: input.travellers,
          stays: pkg.stays.map((s, i) => ({ city: s.city, hotelId: String(s.hotel), nights: s.nights, choice: choices[i] })),
          visaType: pkg.visaType,
          extraIds: (pkg.extras ?? []).map(String),
        },
        audience,
      );
      return fromQuote(q, String(pkg.ticket), pkg._id, choices);
    }
    case 'custom': {
      const q = await buildQuote(input, audience);
      return fromQuote(q, input.ticketId, undefined, input.stays.map((x) => x.choice));
    }
  }
}

function fromQuote(q: Awaited<ReturnType<typeof buildQuote>>, ticketId?: string, packageId?: unknown, choices?: (RoomChoice | undefined)[]) {
  if (!q.group) throw badRequest('Pick a room option for every hotel stay');
  const items: Record<string, unknown>[] = q.stays.map((s, i) => ({
    kind: 'hotel', ref: s.hotelId, label: s.hotelName, order: s.order, city: s.city,
    checkIn: s.checkIn, checkOut: s.checkOut, nights: s.nights, room: choices?.[i],
  }));
  if (ticketId) items.push({ kind: 'ticket', ref: ticketId, label: q.ticket?.sector, pricePkr: q.group.ticketPkr });
  items.push({ kind: 'visa', label: q.visaType, pricePkr: q.group.visaPkr });
  for (const r of q.transport.vehicle?.routes ?? []) items.push({ kind: 'vehicle_route', label: `${q.transport.vehicle!.name} ${r.route}`, pricePkr: r.sar * q.sarRate });
  for (const e of q.extras) items.push({ kind: 'extra', ref: e.id, label: e.name });
  return { totalPkr: q.group.totalPkr, ticketId, packageId, departDate: q.travelDates.from, items, transport: q.transport.type };
}

/**
 * Create a booking. It starts as Pending; ticket seats are held from this
 * moment (at least 2 hours, up to the admin maximum). Seats and the booking are
 * written in one transaction, so a seat is never sold twice.
 */
export async function createBooking(input: BookingInput, user: AuthUser, extra: BookingExtras = {}) {
  const audience: Audience = user.type === 'agent' ? { kind: 'agent', levelId: user.priceLevelId ?? null } : { kind: 'customer' };
  const priced = await priceBooking(input, audience);
  const settings = await getSettings();
  const t = input.travellers;
  const seats = seatsNeeded(t);

  return withTxn(async (session) => {
    let holdUntil: Date | undefined;
    let ticket;
    if (priced.ticketId) {
      ticket = await TicketModel.findOneAndUpdate(
        { _id: priced.ticketId, active: true, seatsLeft: { $gte: seats } },
        { $inc: { seatsLeft: -seats } },
        { session, returnDocument: 'after' },
      );
      if (!ticket) throw conflict('Not enough seats left on this ticket');
      holdUntil = seatHoldUntil(new Date(), ticket.holdHours ?? 2, settings.maxSeatHoldHours);
    }
    const isAgent = user.type === 'agent';
    const booking = new BookingModel({
        ref: bookingRef(),
        user: user.id,
        agent: user.agentId,
        type: input.type,
        status: 'pending',
        package: 'packageId' in priced ? priced.packageId : undefined,
        ticket: priced.ticketId,
        transport: 'transport' in priced ? priced.transport : input.type === 'hotel' ? 'none' : 'bus',
        counts: t,
        travellers: extra.travellerList ?? [],
        items: priced.items,
        sarRate: settings.sarToPkr,
        totalPkr: priced.totalPkr,
        // Agents pay the full amount before a booking is confirmed.
        minAdvancePkr: isAgent ? priced.totalPkr : advanceDue(priced.totalPkr, settings.minAdvancePercent),
        departDate: priced.departDate,
        dueDate: priced.departDate ? addDays(priced.departDate, -settings.balanceDueDaysBeforeDeparture) : undefined,
        holdUntil,
        contact: { name: extra.contact?.name ?? user.name, mobile: extra.contact?.mobile ?? user.mobile, email: extra.contact?.email },
        notes: extra.notes,
        history: [{ status: 'pending', by: user.id }],
      });
    await booking.save({ session });
    if (ticket && holdUntil) {
      await SeatHoldModel.create([{ ticket: ticket._id, booking: booking._id, seats, heldUntil: holdUntil }], { session });
    }
    await notify('booking_received', { mobile: booking.contact?.mobile ?? undefined, email: booking.contact?.email ?? undefined, userId: String(user.id) }, { ref: booking.ref, totalPkr: booking.totalPkr, name: booking.contact?.name }, { staff: true });
    return booking;
  });
}

async function releaseSeats(bookingId: unknown, session: ClientSession) {
  const holds = await SeatHoldModel.find({ booking: bookingId as never, status: 'held' }).session(session);
  for (const h of holds) {
    await TicketModel.updateOne({ _id: h.ticket }, { $inc: { seatsLeft: h.seats } }, { session });
    h.status = 'released';
    await h.save({ session });
  }
}

const NEXT: Partial<Record<BookingStatus, BookingStatus[]>> = {
  pending: ['accepted', 'rejected', 'cancelled', 'expired'],
  accepted: ['confirmed', 'cancelled', 'expired'],
  confirmed: ['voucher_issued', 'cancelled'],
  voucher_issued: ['completed', 'cancelled'],
};

export async function changeStatus(bookingId: string, to: BookingStatus, by: string | undefined, note?: string) {
  return withTxn(async (session) => {
    const b = await BookingModel.findById(bookingId).session(session);
    if (!b) throw notFound('Booking');
    if (!NEXT[b.status as BookingStatus]?.includes(to)) throw badRequest(`A ${b.status} booking cannot become ${to}`);
    b.status = to;
    if (to === 'rejected') b.rejectReason = note;
    if (to === 'cancelled') b.cancelReason = note;
    b.history.push({ status: to, by, note } as never);
    if (['rejected', 'cancelled', 'expired'].includes(to)) await releaseSeats(b._id, session);
    if (to === 'confirmed') await SeatHoldModel.updateMany({ booking: b._id, status: 'held' }, { $set: { status: 'sold' } }, { session });
    await b.save({ session });
    const to_ = { mobile: b.contact?.mobile ?? undefined, email: b.contact?.email ?? undefined, userId: String(b.user) };
    if (to === 'accepted') await notify('booking_accepted', to_, { ref: b.ref, totalPkr: b.totalPkr, minAdvancePkr: b.minAdvancePkr });
    if (to === 'rejected') await notify('booking_rejected', to_, { ref: b.ref, reason: note });
    if (to === 'expired') await notify('booking_expired', to_, { ref: b.ref });
    return b;
  });
}

/** Staff verify an uploaded receipt; enough paid on an accepted booking confirms it. */
export async function verifyPayment(paymentId: string, by: string) {
  const r = await withTxn(async (session) => {
    const p = await PaymentModel.findById(paymentId).session(session);
    if (!p) throw notFound('Payment');
    if (p.status !== 'uploaded') throw badRequest(`Payment is already ${p.status}`);
    const b = await BookingModel.findById(p.booking).session(session);
    if (!b) throw notFound('Booking');
    if (!['pending', 'accepted', 'confirmed', 'voucher_issued'].includes(b.status)) throw badRequest(`Booking is ${b.status}`);
    p.status = 'verified';
    p.verifiedBy = by as never;
    p.verifiedAt = new Date();
    await p.save({ session });
    b.paidPkr = (b.paidPkr ?? 0) + p.amountPkr;
    if (b.status === 'accepted' && b.paidPkr >= (b.minAdvancePkr ?? 0)) {
      b.status = 'confirmed';
      b.history.push({ status: 'confirmed', by, note: 'Advance received' } as never);
      await SeatHoldModel.updateMany({ booking: b._id, status: 'held' }, { $set: { status: 'sold' } }, { session });
    }
    await b.save({ session });
    await notify('payment_verified', { mobile: b.contact?.mobile ?? undefined, email: b.contact?.email ?? undefined, userId: String(b.user) }, { ref: b.ref, amountPkr: p.amountPkr, balancePkr: b.totalPkr - b.paidPkr });
    return { payment: p, booking: b };
  });
  if (r.booking.status === 'confirmed') await lockCosts(r.booking._id);
  return r;
}

/** Release seats whose hold time passed with no receipt; the booking expires. */
export async function expireHolds(now = new Date()) {
  const due = await SeatHoldModel.find({ status: 'held', heldUntil: { $lte: now } }).lean();
  let expired = 0;
  for (const h of due) {
    const hasReceipt = await PaymentModel.exists({ booking: h.booking, status: { $in: ['uploaded', 'verified'] } });
    if (hasReceipt) continue;
    const b = await BookingModel.findById(h.booking, 'status').lean();
    if (b && ['pending', 'accepted'].includes(b.status)) {
      await changeStatus(String(h.booking), 'expired', undefined, 'Seat hold time passed without a receipt');
      expired++;
    }
  }
  return expired;
}

export function balanceOf(b: { totalPkr: number; paidPkr?: number | null }) {
  return Math.max(0, b.totalPkr - (b.paidPkr ?? 0));
}

export { daysBetween };
