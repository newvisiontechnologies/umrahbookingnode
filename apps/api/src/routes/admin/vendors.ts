/**
 * Staff side of vendors (spec: Vendors, Vendor ledger): accounts and logins,
 * Rate comparison, Pending pricing and Cost changed lists, and payments.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { HotelModel, HotelRateModel, TicketModel, UserModel, VendorModel, VendorPaymentModel, VendorVisaCostModel, VisaPriceModel } from '../../models/index.js';
import { ah, badRequest, conflict, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { notify } from '../../lib/notify.js';
import { normaliseMobile } from '../../lib/refs.js';
import { storedPath, uploader } from '../../lib/upload.js';
import { day, mobile, objectId, tieredPrice } from '../../lib/validate.js';
import { sendTable } from '../../lib/export.js';
import { refreshPackages } from '../../services/packages.js';
import { vendorLedger } from '../../services/vendors.js';

export const vendorsRouter = Router();

const supplies = z.object({ hotels: z.boolean(), tickets: z.boolean(), visa: z.boolean() }).partial();

vendorsRouter.get('/vendors', requireStaff('vendors'), ah(async (_req, res) => {
  const vendors = await VendorModel.find().sort({ companyName: 1 }).lean();
  const counts = await Promise.all(vendors.map(async (v) => ({
    rates: await HotelRateModel.countDocuments({ vendor: v._id }),
    tickets: await TicketModel.countDocuments({ vendor: v._id }),
    balancePkr: (await vendorLedger(String(v._id))).balancePkr,
  })));
  res.json({ vendors: vendors.map((v, i) => ({ ...v, ...counts[i] })) });
}));

/** Only admin creates partner accounts; the partner gets the login by WhatsApp, SMS and email. */
vendorsRouter.post('/vendors', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({
    companyName: z.string().min(2), contactPerson: z.string().min(2), mobile, email: z.email().optional(),
    supplies, password: z.string().min(10), reliability: z.number().int().min(1).max(5).optional(), notes: z.string().optional(),
  }).parse(req.body);
  const phone = normaliseMobile(body.mobile);
  if (await UserModel.exists({ mobile: phone })) throw conflict('This mobile number already has an account');
  const user = await UserModel.create({ name: body.contactPerson, mobile: phone, email: body.email, type: 'vendor', passwordHash: await bcrypt.hash(body.password, 10) });
  const v = await VendorModel.create({ user: user._id, companyName: body.companyName, contactPerson: body.contactPerson, mobile: phone, email: body.email, supplies: body.supplies, reliability: body.reliability, notes: body.notes });
  await notify('vendor_account', { mobile: phone, email: body.email }, { companyName: v.companyName, portalUrl: process.env.PARTNER_PORTAL_URL ?? 'https://admin.umrahbooking.pk/partner' }, { channels: ['whatsapp', 'sms', 'email'] });
  await audit(req, 'create', 'vendor', v._id, undefined, { ...body, password: undefined });
  res.status(201).json({ vendor: v });
}));

vendorsRouter.patch('/vendors/:id', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({
    companyName: z.string().min(2), contactPerson: z.string().min(2), email: z.email(), supplies, status: z.enum(['active', 'blocked']),
    reliability: z.number().int().min(1).max(5), notes: z.string(), password: z.string().min(10),
  }).partial().parse(req.body);
  const v = await VendorModel.findById(objectId.parse(req.params.id));
  if (!v) throw notFound('Vendor');
  const { password, ...rest } = body;
  v.set(rest);
  await v.save();
  await UserModel.updateOne({ _id: v.user }, { ...(password && { passwordHash: await bcrypt.hash(password, 10) }), ...(body.status && { status: body.status }), ...(body.email && { email: body.email }) });
  await audit(req, 'update', 'vendor', v._id, undefined, { ...rest, password: password ? '(changed)' : undefined });
  res.json({ vendor: v });
}));

/** Every item and cost rate of one vendor. */
vendorsRouter.get('/vendors/:id', requireStaff('vendors'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const vendor = await VendorModel.findById(id).lean();
  if (!vendor) throw notFound('Vendor');
  const [rates, tickets, visa, hotelsAdded] = await Promise.all([
    HotelRateModel.find({ vendor: id }).sort({ from: 1 }).populate('hotel', 'name city').lean(),
    TicketModel.find({ vendor: id }).sort({ departAt: 1 }).populate('airline', 'name').lean(),
    VendorVisaCostModel.find({ vendor: id }).lean(),
    HotelModel.find({ addedByVendor: id }, 'name city reviewStatus').lean(),
  ]);
  res.json({ vendor, rates, tickets, visa, hotelsAdded });
}));

// ------------------------------------------------------------------ Rate comparison

/** All vendors' rates for the same hotel and dates side by side, lowest cost first. */
vendorsRouter.get('/rate-comparison', requireStaff('rates'), ah(async (req, res) => {
  const q = z.object({ hotel: objectId.optional(), from: day.optional(), to: day.optional() }).parse(req.query);
  const filter: Record<string, unknown> = { vendor: { $ne: null }, status: { $ne: 'not_chosen' } };
  if (q.hotel) filter.hotel = q.hotel;
  if (q.from) filter.to = { $gte: q.from };
  if (q.to) filter.from = { $lte: q.to };
  const rates = await HotelRateModel.find(filter).sort({ hotel: 1, from: 1, costSar: 1 }).populate('hotel', 'name city').populate('vendor', 'companyName reliability').lean();
  // Group rates that overlap for the same hotel.
  const groups: { hotel: unknown; from: string; to: string; rates: typeof rates; lowestCostSar: number }[] = [];
  for (const r of rates) {
    const hid = String((r.hotel as { _id?: unknown })?._id ?? r.hotel);
    const g = groups.find((x) => String((x.hotel as { _id?: unknown })?._id) === hid && x.from <= r.to && x.to >= r.from);
    if (g) {
      g.rates.push(r);
      g.from = g.from < r.from ? g.from : r.from;
      g.to = g.to > r.to ? g.to : r.to;
    } else groups.push({ hotel: r.hotel, from: r.from, to: r.to, rates: [r], lowestCostSar: Infinity });
  }
  for (const g of groups) {
    g.rates.sort((a, z) => (a.costSar ?? 0) - (z.costSar ?? 0));
    g.lowestCostSar = g.rates[0]?.costSar ?? 0;
  }
  res.json({ groups });
}));

/** Choose a vendor's rate: it waits as Pending pricing; overlapping offers become Not chosen. */
vendorsRouter.post('/vendor-rates/:id/choose', requireStaff('rates'), ah(async (req, res) => {
  const r = await HotelRateModel.findById(objectId.parse(req.params.id));
  if (!r || !r.vendor) throw notFound('Vendor rate');
  if (r.status !== 'offered' && r.status !== 'not_chosen') throw badRequest(`This rate is already ${r.status.replace('_', ' ')}`);
  r.status = 'pending_pricing';
  await r.save();
  await HotelRateModel.updateMany({ _id: { $ne: r._id }, hotel: r.hotel, vendor: { $ne: null }, status: 'offered', from: { $lte: r.to }, to: { $gte: r.from } }, { status: 'not_chosen' });
  await audit(req, 'vendor_rate:choose', 'hotel_rate', r._id);
  res.json({ rate: r });
}));

// ------------------------------------------------------------------ Pending pricing and Cost changed

vendorsRouter.get('/pending-pricing', requireStaff('rates'), ah(async (_req, res) => {
  const [rates, tickets, visa, hotels] = await Promise.all([
    HotelRateModel.find({ status: { $in: ['pending_pricing', 'cost_changed'] } }).sort({ from: 1 }).populate('hotel', 'name city').populate('vendor', 'companyName').lean(),
    TicketModel.find({ status: { $in: ['pending_pricing', 'cost_changed'] } }).sort({ departAt: 1 }).populate('airline', 'name').populate('vendor', 'companyName').lean(),
    VisaPriceModel.find({ costChanged: true }).populate('vendor', 'companyName').lean(),
    HotelModel.find({ reviewStatus: 'pending' }).populate('addedByVendor', 'companyName').lean(),
  ]);
  res.json({ rates, tickets, visa, hotelsToReview: hotels });
}));

/** Set the customer and agent selling rates of a chosen vendor rate and publish it. */
vendorsRouter.post('/vendor-rates/:id/publish', requireStaff('rates'), ah(async (req, res) => {
  const { fullRoomSar } = z.object({ fullRoomSar: tieredPrice }).parse(req.body);
  const r = await HotelRateModel.findById(objectId.parse(req.params.id));
  if (!r) throw notFound('Rate');
  if (!['pending_pricing', 'cost_changed', 'published'].includes(r.status)) throw badRequest('Choose this rate in Rate comparison first');
  const hotel = await HotelModel.findById(r.hotel, 'reviewStatus name').lean();
  if (hotel?.reviewStatus !== 'approved') throw badRequest(`Approve the hotel ${hotel?.name ?? ''} first`);
  const overlap = await HotelRateModel.exists({ _id: { $ne: r._id }, hotel: r.hotel, status: { $in: ['published', 'cost_changed'] }, from: { $lte: r.to }, to: { $gte: r.from } });
  if (overlap) throw badRequest('These dates overlap another published season for this hotel');
  const before = r.toObject();
  r.set({ fullRoomSar, status: 'published', publishedAt: new Date() });
  await r.save();
  await audit(req, 'vendor_rate:publish', 'hotel_rate', r._id, before, { fullRoomSar });
  const refreshed = await refreshPackages({ 'stays.hotel': r.hotel });
  res.json({ rate: r, packagesRefreshed: refreshed });
}));

/** Set selling fares of a vendor ticket and publish it. */
vendorsRouter.post('/vendor-tickets/:id/publish', requireStaff('rates'), ah(async (req, res) => {
  const body = z.object({ fares: z.object({ adult: tieredPrice, child: tieredPrice, infant: tieredPrice }), holdHours: z.number().min(2).optional() }).parse(req.body);
  const t = await TicketModel.findById(objectId.parse(req.params.id));
  if (!t) throw notFound('Ticket');
  const before = t.toObject();
  for (const k of ['adult', 'child', 'infant'] as const) {
    const f = t.fares.find((x) => x.type === k);
    if (f) f.price = body.fares[k] as never;
    else t.fares.push({ type: k, price: body.fares[k] } as never);
  }
  if (body.holdHours) t.holdHours = body.holdHours;
  t.status = 'published';
  await t.save();
  await audit(req, 'vendor_ticket:publish', 'ticket', t._id, before, body);
  await refreshPackages({ ticket: t._id });
  res.json({ ticket: t });
}));

/** Use a vendor's visa cost for our selling visa price, and/or mark a cost change as reviewed. */
vendorsRouter.put('/vendor-visa', requireStaff('rates'), ah(async (req, res) => {
  const body = z.object({ visaType: z.enum(['with_bus', 'without_bus']), passengerType: z.enum(['adult', 'child', 'infant']), vendor: objectId, price: tieredPrice, currency: z.enum(['SAR', 'PKR']) }).parse(req.body);
  const cost = await VendorVisaCostModel.findOne({ vendor: body.vendor, visaType: body.visaType, passengerType: body.passengerType }).lean();
  if (!cost) throw notFound('Partner visa cost');
  await VisaPriceModel.deleteMany({ visaType: body.visaType, passengerType: body.passengerType });
  const v = await VisaPriceModel.create({ ...body, cost: cost.currency === body.currency ? cost.cost : cost.cost, active: true, costChanged: false });
  await audit(req, 'vendor_visa:use', 'visa_price', v._id, undefined, body);
  await refreshPackages({ visaType: body.visaType });
  res.json({ visaPrice: v });
}));

vendorsRouter.post('/vendor-hotels/:id/review', requireStaff('catalog'), ah(async (req, res) => {
  const { approve } = z.object({ approve: z.boolean() }).parse(req.body);
  const h = await HotelModel.findOne({ _id: objectId.parse(req.params.id), reviewStatus: 'pending' });
  if (!h) throw notFound('Hotel to review');
  if (approve) {
    h.reviewStatus = 'approved';
    await h.save();
  } else {
    await HotelRateModel.deleteMany({ hotel: h._id, status: { $in: ['offered', 'not_chosen'] } });
    await h.deleteOne();
  }
  await audit(req, approve ? 'vendor_hotel:approve' : 'vendor_hotel:reject', 'hotel', h._id);
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Vendor ledger

vendorsRouter.get('/vendors/:id/ledger', requireStaff('vendors'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const v = await VendorModel.findById(id, 'companyName').lean();
  if (!v) throw notFound('Vendor');
  const q = z.object({ from: day.optional(), to: day.optional() }).parse(req.query);
  const l = await vendorLedger(id, q.from, q.to);
  await sendTable(res, req.query.format, {
    title: 'Vendor ledger', subtitle: `${v.companyName}${q.from || q.to ? ` · ${q.from ?? 'start'} to ${q.to ?? 'today'}` : ''} · opening balance PKR ${l.openingPkr.toLocaleString('en-PK')}`,
    cols: [{ key: 'date', label: 'Date' }, { key: 'ref', label: 'Booking / ref' }, { key: 'detail', label: 'Detail', flex: 2.5 }, { key: 'owedPkr', label: 'Owed (PKR)', money: true }, { key: 'paidPkr', label: 'Paid (PKR)', money: true }, { key: 'balancePkr', label: 'Balance (PKR)', money: true }],
    rows: l.lines,
    totals: { date: 'Total', owedPkr: l.owedPkr, paidPkr: l.paidPkr, balancePkr: l.balancePkr },
  }, { summary: { openingPkr: l.openingPkr, owedPkr: l.owedPkr, paidPkr: l.paidPkr, balancePkr: l.balancePkr }, payments: l.payments });
}));

const vendorReceipts = uploader('vendors');
vendorsRouter.post('/vendors/:id/payments', requireStaff('vendors'), vendorReceipts.single('receipt'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  if (!(await VendorModel.exists({ _id: id }))) throw notFound('Vendor');
  const body = z.object({ date: day, amountPkr: z.coerce.number().int().min(1), method: z.enum(['bank_transfer', 'cash', 'cheque']), reference: z.string().max(100).optional(), note: z.string().max(300).optional() }).parse(req.body);
  const p = await VendorPaymentModel.create({ ...body, vendor: id, receiptFile: storedPath('vendors', req.file), recordedBy: req.user!.id });
  await audit(req, 'vendor_payment', 'vendor', id, undefined, body);
  res.status(201).json({ payment: p });
}));
