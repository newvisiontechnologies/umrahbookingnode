import { Router } from 'express';
import { z } from 'zod';
import { AgentModel, BookingModel, HajjRegistrationModel, HotelRateModel, PaymentModel, SeatHoldModel, TicketModel, UserModel, PriceLevelModel } from '../../models/index.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { notify } from '../../lib/notify.js';
import { objectId, page } from '../../lib/validate.js';
import { balanceOf, changeStatus, verifyPayment } from '../../services/bookings.js';
import { ensureInvoice } from '../../services/documents.js';
import { VoucherModel, InvoiceModel } from '../../models/index.js';
import { BOOKING_STATUSES, HAJJ_STATUSES, VISA_STATUSES } from '@umrah/shared';

export const operationsRouter = Router();

// ------------------------------------------------------------------ Home screen

operationsRouter.get('/dashboard', requireStaff('bookings'), ah(async (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const live = { status: { $in: ['confirmed', 'voucher_issued'] } };
  const [checkIns, checkOuts, seatsLeft, readyVouchers, pendingPricing] = await Promise.all([
    BookingModel.countDocuments({ ...live, items: { $elemMatch: { kind: 'hotel', checkIn: today } } } as Record<string, unknown>),
    BookingModel.countDocuments({ ...live, items: { $elemMatch: { kind: 'hotel', checkOut: today } } } as Record<string, unknown>),
    TicketModel.aggregate([{ $match: { active: true, departAt: { $gte: new Date() } } }, { $group: { _id: null, n: { $sum: '$seatsLeft' } } }]),
    BookingModel.countDocuments({ status: 'confirmed' }),
    Promise.all([HotelRateModel.countDocuments({ status: { $in: ['pending_pricing', 'cost_changed'] } }), TicketModel.countDocuments({ status: { $in: ['pending_pricing', 'cost_changed'] } })]).then(([a, b]) => a + b),
  ]);
  const [pending, receipts, held, departures, agents, hajj, paidMonth, inMakkah, inMadinah] = await Promise.all([
    BookingModel.countDocuments({ status: 'pending' }),
    PaymentModel.countDocuments({ status: 'uploaded' }),
    SeatHoldModel.aggregate([{ $match: { status: 'held' } }, { $group: { _id: null, seats: { $sum: '$seats' } } }]),
    BookingModel.countDocuments({ departDate: today, status: { $in: ['confirmed', 'voucher_issued'] } }),
    AgentModel.countDocuments({ status: 'pending' }),
    HajjRegistrationModel.countDocuments({ status: 'new' }),
    PaymentModel.aggregate([{ $match: { status: 'verified', verifiedAt: { $gte: new Date(monthStart) } } }, { $group: { _id: null, total: { $sum: '$amountPkr' } } }]),
    peopleIn('makkah', today),
    peopleIn('madinah', today),
  ]);
  res.json({
    bookingsAwaitingApproval: pending,
    receiptsAwaitingVerification: receipts,
    seatsOnHold: held[0]?.seats ?? 0,
    departuresToday: departures,
    peopleInMakkah: inMakkah,
    peopleInMadinah: inMadinah,
    paymentsThisMonthPkr: paidMonth[0]?.total ?? 0,
    newAgentRegistrations: agents,
    newHajjRegistrations: hajj,
    checkInsToday: checkIns,
    checkOutsToday: checkOuts,
    seatsLeft: seatsLeft[0]?.n ?? 0,
    vouchersToIssue: readyVouchers,
    pendingPricing,
  });
}));

async function peopleIn(city: 'makkah' | 'madinah', today: string) {
  const r = await BookingModel.aggregate([
    { $match: { status: { $in: ['confirmed', 'voucher_issued'] } } },
    { $unwind: '$items' },
    { $match: { 'items.kind': 'hotel', 'items.city': city, 'items.checkIn': { $lte: today }, 'items.checkOut': { $gt: today } } },
    { $group: { _id: null, n: { $sum: { $add: ['$counts.adults', '$counts.childrenWithBed', '$counts.childrenNoBed', '$counts.infants'] } } } },
  ]);
  return r[0]?.n ?? 0;
}

// ------------------------------------------------------------------ Bookings

operationsRouter.get('/bookings', requireStaff('bookings'), ah(async (req, res) => {
  const q = page.extend({ status: z.enum(BOOKING_STATUSES).optional(), type: z.string().optional(), search: z.string().optional() }).parse(req.query);
  const filter: Record<string, unknown> = {};
  if (q.status) filter.status = q.status;
  if (q.type) filter.type = q.type;
  if (q.search) filter.$or = [{ ref: q.search.toUpperCase() }, { 'contact.mobile': { $regex: q.search.replace(/\D/g, '') } }, { 'travellers.name': { $regex: q.search, $options: 'i' } }];
  const [items, total] = await Promise.all([
    BookingModel.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).populate('agent', 'agencyName').lean(),
    BookingModel.countDocuments(filter),
  ]);
  res.json({ bookings: items.map((b) => ({ ...b, balancePkr: balanceOf(b) })), total, page: q.page });
}));

operationsRouter.get('/bookings/:id', requireStaff('bookings'), ah(async (req, res) => {
  const b = await BookingModel.findById(objectId.parse(req.params.id)).populate('agent', 'agencyName phone').populate('package', 'title slug').lean();
  if (!b) throw notFound('Booking');
  const [payments, voucher, invoice] = await Promise.all([
    PaymentModel.find({ booking: b._id }).lean(),
    VoucherModel.findOne({ booking: b._id }, 'no status version issuedAt').lean(),
    InvoiceModel.findOne({ booking: b._id }, 'no issuedAt').lean(),
  ]);
  res.json({ booking: { ...b, balancePkr: balanceOf(b) }, payments, voucher, invoice });
}));

operationsRouter.post('/bookings/:id/status', requireStaff('bookings'), ah(async (req, res) => {
  const body = z.object({ status: z.enum(['accepted', 'rejected', 'cancelled', 'completed']), reason: z.string().optional() }).parse(req.body);
  if (body.status === 'rejected' && !body.reason) throw badRequest('Give a reason for rejecting');
  const b = await changeStatus(objectId.parse(req.params.id), body.status, req.user!.id, body.reason);
  if (body.status === 'accepted') await ensureInvoice(String(b._id));
  await audit(req, `booking:${body.status}`, 'booking', b._id, undefined, body);
  res.json({ booking: b });
}));

operationsRouter.post('/bookings/:id/visa', requireStaff('operations'), ah(async (req, res) => {
  const body = z.object({ travellerId: objectId, visaStatus: z.enum(VISA_STATUSES), visaNo: z.string().optional() }).parse(req.body);
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  const t = b.travellers.id(body.travellerId);
  if (!t) throw notFound('Traveller');
  t.visaStatus = body.visaStatus;
  if (body.visaNo) t.visaNo = body.visaNo;
  await b.save();
  await audit(req, 'visa_status', 'booking', b._id, undefined, body);
  res.json({ booking: b });
}));

// ------------------------------------------------------------------ Payments

operationsRouter.get('/payments', requireStaff('payments'), ah(async (req, res) => {
  const status = z.enum(['uploaded', 'verified', 'rejected']).optional().parse(req.query.status);
  res.json({ payments: await PaymentModel.find((status ? { status } : {}) as Record<string, unknown>).sort({ createdAt: -1 }).limit(200).populate('booking', 'ref totalPkr paidPkr status').lean() });
}));

operationsRouter.post('/payments/:id/verify', requireStaff('payments'), ah(async (req, res) => {
  const r = await verifyPayment(objectId.parse(req.params.id), req.user!.id);
  await audit(req, 'payment:verify', 'payment', r.payment._id);
  res.json(r);
}));

operationsRouter.post('/payments/:id/reject', requireStaff('payments'), ah(async (req, res) => {
  const { reason } = z.object({ reason: z.string().min(3) }).parse(req.body);
  const p = await PaymentModel.findById(objectId.parse(req.params.id));
  if (!p) throw notFound('Payment');
  if (p.status !== 'uploaded') throw badRequest(`Payment is already ${p.status}`);
  p.status = 'rejected';
  p.rejectReason = reason;
  await p.save();
  const b = await BookingModel.findById(p.booking).lean();
  await notify('payment_rejected', { mobile: b?.contact?.mobile ?? undefined, email: b?.contact?.email ?? undefined, userId: b ? String(b.user) : undefined }, { ref: b?.ref, reason });
  await audit(req, 'payment:reject', 'payment', p._id, undefined, { reason });
  res.json({ payment: p });
}));

// ------------------------------------------------------------------ B2B agents

operationsRouter.get('/agents', requireStaff('agents'), ah(async (req, res) => {
  const status = req.query.status as string | undefined;
  res.json({ agents: await AgentModel.find((status ? { status } : {}) as Record<string, unknown>).sort({ createdAt: -1 }).populate('priceLevel', 'name').lean() });
}));

operationsRouter.post('/agents/:id/status', requireStaff('agents'), ah(async (req, res) => {
  const body = z.object({ status: z.enum(['approved', 'rejected', 'blocked']), reason: z.string().optional(), priceLevel: objectId.nullable().optional() }).parse(req.body);
  const a = await AgentModel.findById(objectId.parse(req.params.id));
  if (!a) throw notFound('Agent');
  a.status = body.status;
  a.rejectReason = body.reason;
  if (body.priceLevel !== undefined) a.set('priceLevel', body.priceLevel);
  await a.save();
  await UserModel.updateOne({ _id: a.user }, { status: body.status === 'blocked' ? 'blocked' : 'active' });
  if (body.status !== 'blocked') await notify(body.status === 'approved' ? 'agent_approved' : 'agent_rejected', { mobile: a.phone, email: a.email ?? undefined, userId: String(a.user) }, { agencyName: a.agencyName, reason: body.reason });
  await audit(req, `agent:${body.status}`, 'agent', a._id, undefined, body);
  res.json({ agent: a });
}));

operationsRouter.get('/price-levels', requireStaff('agents'), ah(async (_req, res) => res.json({ levels: await PriceLevelModel.find().lean() })));

// ------------------------------------------------------------------ Hajj registrations

operationsRouter.get('/hajj', requireStaff('hajj'), ah(async (req, res) => {
  const status = req.query.status as string | undefined;
  res.json({ registrations: await HajjRegistrationModel.find((status ? { status } : {}) as Record<string, unknown>).sort({ createdAt: -1 }).lean() });
}));

operationsRouter.post('/hajj/:id/status', requireStaff('hajj'), ah(async (req, res) => {
  const { status } = z.object({ status: z.enum(HAJJ_STATUSES) }).parse(req.body);
  const r = await HajjRegistrationModel.findByIdAndUpdate(objectId.parse(req.params.id), { status }, { returnDocument: 'after' });
  if (!r) throw notFound('Registration');
  await audit(req, `hajj:${status}`, 'hajj_registration', r._id);
  res.json({ registration: r });
}));
