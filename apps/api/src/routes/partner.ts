/**
 * Partner Portal (spec: Vendor portal). Vendors log in here; every word they see
 * says "partner". They enter their own items at cost price only, and never see
 * selling prices, customers, agents or other vendors' rates.
 */
import { Router, type Request } from 'express';
import { z } from 'zod';
import { ticketSummary } from '@umrah/shared';
import { AirlineModel, HotelModel, HotelRateModel, TicketModel, VendorModel, VendorVisaCostModel, VisaPriceModel } from '../models/index.js';
import { slugify } from '../models/common.js';
import { ah, badRequest, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, requireType } from '../lib/auth.js';
import { notify } from '../lib/notify.js';
import { day, objectId } from '../lib/validate.js';
import { sendTable } from '../lib/export.js';
import { passengerList, roomingList, vendorLedger, visaList } from '../services/vendors.js';

export const partnerRouter = Router();
partnerRouter.use(requireAuth, requireType('vendor'));

async function me(req: Request) {
  const v = await VendorModel.findOne({ user: req.user!.id }).lean();
  if (!v || v.status !== 'active') throw forbidden('Your partner account is not active');
  return v;
}
function needs(v: { supplies?: { hotels?: boolean | null; tickets?: boolean | null; visa?: boolean | null } | null }, what: 'hotels' | 'tickets' | 'visa') {
  if (!v.supplies?.[what]) throw forbidden('This section is not part of your partner account');
}
const staffAlert = (event: 'vendor_cost_changed' | 'vendor_item_added', vendor: string, item: string) => notify(event, {}, { vendor, item }, { staff: true, channels: [] });

partnerRouter.get('/me', ah(async (req, res) => {
  const v = await me(req);
  res.json({ partner: { companyName: v.companyName, contactPerson: v.contactPerson, mobile: v.mobile, email: v.email, supplies: v.supplies }, greeting: 'Welcome, partner' });
}));

// ------------------------------------------------------------------ My hotels

partnerRouter.get('/hotels', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'hotels');
  const hotels = await HotelModel.find({ $or: [{ reviewStatus: 'approved' }, { addedByVendor: v._id }] }, 'name city stars distanceM address reviewStatus').sort({ city: 1, name: 1 }).lean();
  const rates = await HotelRateModel.find({ vendor: v._id }, 'hotel from to costSar status costHistory updatedAt createdAt').sort({ from: 1 }).populate('hotel', 'name city').lean();
  // A partner sees whether their rate is in use, never our selling price.
  const shown = rates.map((r) => ({ ...r, state: r.status === 'offered' ? 'Waiting for review' : r.status === 'not_chosen' ? 'Not used for these dates' : 'In use' }));
  res.json({ hotels, rates: shown });
}));

/** A hotel not in our list: staff review it before it is used. */
partnerRouter.post('/hotels', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'hotels');
  const body = z.object({ name: z.string().min(2), city: z.enum(['makkah', 'madinah']), address: z.string().optional(), stars: z.number().int().min(0).max(5).optional(), distanceM: z.number().min(0).optional() }).parse(req.body);
  const hotel = await HotelModel.create({ ...body, slug: `${slugify(body.name)}-${Date.now().toString(36)}`, reviewStatus: 'pending', showOnWebsite: false, addedByVendor: v._id });
  await staffAlert('vendor_item_added', v.companyName, `new hotel ${hotel.name} (needs review)`);
  res.status(201).json({ hotel });
}));

const rateBody = z.object({ hotelId: objectId, from: day, to: day, costSar: z.number().min(0) });

partnerRouter.post('/rates', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'hotels');
  const body = rateBody.parse(req.body);
  if (body.to < body.from) throw badRequest('To date must be after From date');
  const hotel = await HotelModel.findOne({ _id: body.hotelId, $or: [{ reviewStatus: 'approved' }, { addedByVendor: v._id }] }, 'name').lean();
  if (!hotel) throw notFound('Hotel');
  const mine = await HotelRateModel.exists({ vendor: v._id, hotel: hotel._id, status: { $ne: 'not_chosen' }, from: { $lte: body.to }, to: { $gte: body.from } });
  if (mine) throw badRequest('You already have a rate for these dates; change that one instead');
  const rate = await HotelRateModel.create({ hotel: hotel._id, vendor: v._id, from: body.from, to: body.to, costSar: body.costSar, costHistory: [{ costSar: body.costSar }], status: 'offered' });
  await staffAlert('vendor_item_added', v.companyName, `${hotel.name} rate ${body.from} to ${body.to}`);
  res.status(201).json({ rate: { _id: rate._id, hotel: rate.hotel, from: rate.from, to: rate.to, costSar: rate.costSar, status: rate.status } });
}));

/** A partner changes a cost: staff are told and the item shows Cost changed until reviewed. */
partnerRouter.patch('/rates/:id', ah(async (req, res) => {
  const v = await me(req);
  const body = z.object({ costSar: z.number().min(0) }).parse(req.body);
  const rate = await HotelRateModel.findOne({ _id: objectId.parse(req.params.id), vendor: v._id }).populate<{ hotel: { name: string } }>('hotel', 'name');
  if (!rate) throw notFound('Rate');
  if (rate.costSar === body.costSar) return res.json({ ok: true });
  rate.costSar = body.costSar;
  rate.costHistory.push({ costSar: body.costSar } as never);
  if (rate.status === 'published') rate.status = 'cost_changed';
  await rate.save();
  if (['cost_changed', 'pending_pricing'].includes(rate.status)) await staffAlert('vendor_cost_changed', v.companyName, `${rate.hotel.name} ${rate.from} to ${rate.to}: SAR ${body.costSar}`);
  res.json({ rate: { _id: rate._id, costSar: rate.costSar, status: rate.status } });
}));

partnerRouter.delete('/rates/:id', ah(async (req, res) => {
  const v = await me(req);
  const r = await HotelRateModel.findOneAndDelete({ _id: objectId.parse(req.params.id), vendor: v._id, status: { $in: ['offered', 'not_chosen'] } });
  if (!r) throw badRequest('Only a rate that is not in use can be removed; call our team to stop a rate in use');
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ My tickets

const leg = z.object({ direction: z.enum(['out', 'return']), flightNo: z.string(), from: z.string().length(3), to: z.string().length(3), departAt: z.iso.datetime({ offset: true }), arriveAt: z.iso.datetime({ offset: true }) });
const costFares = z.object({ adult: z.number().min(0), child: z.number().min(0), infant: z.number().min(0) });

partnerRouter.get('/airlines', ah(async (_req, res) => res.json({ airlines: await AirlineModel.find({ active: true }, 'name code').sort({ name: 1 }).lean() })));

partnerRouter.get('/tickets', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'tickets');
  const tickets = await TicketModel.find({ vendor: v._id }, '-fares.price').sort({ departAt: 1 }).populate('airline', 'name code').lean();
  res.json({ tickets: tickets.map((t) => ({ ...t, state: t.status === 'pending_pricing' ? 'Waiting for review' : 'In use' })) });
}));

partnerRouter.post('/tickets', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'tickets');
  const body = z.object({ airline: objectId, groupRef: z.string().optional(), pnr: z.string().optional(), legs: z.array(leg).min(2), baggage: z.string().optional(), seatsTotal: z.number().int().min(1), costPkr: costFares }).parse(req.body);
  const s = ticketSummary(body.legs);
  const t = await TicketModel.create({
    vendor: v._id, airline: body.airline, groupRef: body.groupRef, pnr: body.pnr, legs: body.legs, baggage: body.baggage,
    seatsTotal: body.seatsTotal, seatsLeft: body.seatsTotal, status: 'pending_pricing', active: true,
    fares: (['adult', 'child', 'infant'] as const).map((type) => ({ type, costPkr: body.costPkr[type] })),
    costHistory: [{ fares: body.costPkr }],
    from: s.departureCity, to: s.arrivalCity, departAt: new Date(body.legs.filter((l) => l.direction === 'out').sort((a, b) => a.departAt.localeCompare(b.departAt))[0]!.departAt), durationDays: s.durationDays, sector: s.sector,
  });
  await staffAlert('vendor_item_added', v.companyName, `group ticket ${s.sector} ${s.departDate}`);
  res.status(201).json({ ticket: { _id: t._id, sector: t.sector, status: t.status } });
}));

partnerRouter.patch('/tickets/:id', ah(async (req, res) => {
  const v = await me(req);
  const body = z.object({ costPkr: costFares.optional(), seatsTotal: z.number().int().min(1).optional(), baggage: z.string().optional() }).parse(req.body);
  const t = await TicketModel.findOne({ _id: objectId.parse(req.params.id), vendor: v._id });
  if (!t) throw notFound('Ticket');
  if (body.seatsTotal !== undefined) {
    const used = t.seatsTotal - t.seatsLeft;
    if (body.seatsTotal < used) throw badRequest(`${used} seats are already booked`);
    t.seatsLeft = body.seatsTotal - used;
    t.seatsTotal = body.seatsTotal;
  }
  if (body.baggage !== undefined) t.baggage = body.baggage;
  if (body.costPkr) {
    const changed = (['adult', 'child', 'infant'] as const).some((k) => t.fares.find((f) => f.type === k)?.costPkr !== body.costPkr![k]);
    if (changed) {
      for (const k of ['adult', 'child', 'infant'] as const) {
        const f = t.fares.find((x) => x.type === k);
        if (f) f.costPkr = body.costPkr[k];
        else t.fares.push({ type: k, costPkr: body.costPkr[k] } as never);
      }
      t.costHistory.push({ fares: body.costPkr } as never);
      if (t.status === 'published') t.status = 'cost_changed';
      await staffAlert('vendor_cost_changed', v.companyName, `ticket ${t.sector}`);
    }
  }
  await t.save();
  res.json({ ticket: { _id: t._id, status: t.status } });
}));

// ------------------------------------------------------------------ Visa

partnerRouter.get('/visa', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'visa');
  res.json({ costs: await VendorVisaCostModel.find({ vendor: v._id }).lean() });
}));

partnerRouter.put('/visa', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'visa');
  const body = z.object({ visaType: z.enum(['with_bus', 'without_bus']), passengerType: z.enum(['adult', 'child', 'infant']), currency: z.enum(['SAR', 'PKR']).default('SAR'), cost: z.number().min(0) }).parse(req.body);
  const before = await VendorVisaCostModel.findOne({ vendor: v._id, visaType: body.visaType, passengerType: body.passengerType }).lean();
  const c = await VendorVisaCostModel.findOneAndUpdate({ vendor: v._id, visaType: body.visaType, passengerType: body.passengerType }, body, { upsert: true, returnDocument: 'after' });
  // If our selling visa price uses this partner, it now needs review.
  if (before && before.cost !== body.cost) {
    const used = await VisaPriceModel.updateMany({ vendor: v._id, visaType: body.visaType, passengerType: body.passengerType }, { costChanged: true });
    if (used.modifiedCount) await staffAlert('vendor_cost_changed', v.companyName, `visa ${body.visaType} ${body.passengerType}`);
  } else if (!before) await staffAlert('vendor_item_added', v.companyName, `visa cost ${body.visaType} ${body.passengerType}`);
  res.json({ cost: c });
}));

// ------------------------------------------------------------------ My bookings and Partner statement

partnerRouter.get('/bookings/rooming', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'hotels');
  const q = z.object({ hotel: objectId.optional(), from: day.optional(), to: day.optional() }).parse(req.query);
  await sendTable(res, req.query.format, {
    title: 'Rooming list', subtitle: `${v.companyName}${q.from ? ` · ${q.from} to ${q.to ?? ''}` : ''}`,
    cols: [{ key: 'ref', label: 'Booking' }, { key: 'hotel', label: 'Hotel', flex: 1.5 }, { key: 'guests', label: 'Guests', flex: 2.5 }, { key: 'persons', label: 'Persons', flex: 0.6 }, { key: 'roomType', label: 'Room type', flex: 1.2 }, { key: 'rooms', label: 'Rooms', flex: 0.6 }, { key: 'checkIn', label: 'Check-in' }, { key: 'checkOut', label: 'Check-out' }],
    rows: await roomingList(String(v._id), q),
  });
}));

partnerRouter.get('/bookings/passengers', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'tickets');
  const q = z.object({ ticket: objectId.optional() }).parse(req.query);
  await sendTable(res, req.query.format, {
    title: 'Passenger name list', subtitle: v.companyName,
    cols: [{ key: 'ticket', label: 'Ticket', flex: 1.6 }, { key: 'ref', label: 'Booking' }, { key: 'name', label: 'Name', flex: 2 }, { key: 'passportNo', label: 'Passport no.' }, { key: 'type', label: 'Type', flex: 0.7 }],
    rows: await passengerList(String(v._id), q),
  });
}));

partnerRouter.get('/bookings/visa', ah(async (req, res) => {
  const v = await me(req);
  needs(v, 'visa');
  await sendTable(res, req.query.format, {
    title: 'Visa list', subtitle: v.companyName,
    cols: [{ key: 'ref', label: 'Booking' }, { key: 'departDate', label: 'Departure' }, { key: 'name', label: 'Name', flex: 2 }, { key: 'type', label: 'Type', flex: 0.7 }, { key: 'passportNo', label: 'Passport no.' }, { key: 'passportExpiry', label: 'Expiry' }, { key: 'visaStatus', label: 'Visa status' }],
    rows: await visaList(String(v._id)),
  });
}));

partnerRouter.get('/statement', ah(async (req, res) => {
  const v = await me(req);
  const q = z.object({ from: day.optional(), to: day.optional() }).parse(req.query);
  const l = await vendorLedger(String(v._id), q.from, q.to);
  await sendTable(res, req.query.format, {
    title: 'Partner statement', subtitle: `${v.companyName}${q.from || q.to ? ` · ${q.from ?? 'start'} to ${q.to ?? 'today'}` : ''} · opening balance PKR ${l.openingPkr.toLocaleString('en-PK')}`,
    cols: [{ key: 'date', label: 'Date' }, { key: 'ref', label: 'Booking / ref' }, { key: 'detail', label: 'Detail', flex: 2.5 }, { key: 'owedPkr', label: 'Owed (PKR)', money: true }, { key: 'paidPkr', label: 'Paid (PKR)', money: true }, { key: 'balancePkr', label: 'Balance (PKR)', money: true }],
    rows: l.lines,
    totals: { date: 'Total', owedPkr: l.owedPkr, paidPkr: l.paidPkr, balancePkr: l.balancePkr },
  }, { summary: { openingPkr: l.openingPkr, owedPkr: l.owedPkr, paidPkr: l.paidPkr, balancePkr: l.balancePkr } });
}));
