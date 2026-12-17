import { Router } from 'express';
import { z } from 'zod';
import { occupancyBreakdown, ticketSummary } from '@umrah/shared';
import { AirlineModel, ExtraModel, HotelModel, HotelRateModel, ShirkaModel, TicketModel, VehicleModel, VisaPriceModel, RepresentativeModel } from '../../models/index.js';
import { slugify } from '../../models/common.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { day, objectId, tieredPrice } from '../../lib/validate.js';
import { refreshPackages } from '../../services/packages.js';

export const catalogRouter = Router();
catalogRouter.use(requireStaff('catalog'));

const seo = z.object({ metaTitle: z.string().max(70).optional(), metaDescription: z.string().max(170).optional(), focusKeyword: z.string().optional(), ogImage: z.string().optional() }).partial();
const photos = z.array(z.object({ url: z.string(), alt: z.string().optional() }));

// ------------------------------------------------------------------ Hotels

const hotelBody = z.object({
  name: z.string().min(2),
  slug: z.string().optional(),
  city: z.enum(['makkah', 'madinah']),
  address: z.string().optional(),
  location: z.object({ lat: z.number(), lng: z.number() }).optional(),
  stars: z.number().int().min(0).max(5),
  distanceM: z.number().int().min(0).optional(),
  shuttle: z.boolean().optional(),
  photos: photos.optional(),
  facilities: z.array(z.string()).optional(),
  shortDescription: z.string().optional(),
  description: z.string().optional(),
  seo: seo.optional(),
  occupancies: z.array(z.object({ label: z.string(), persons: z.number().int().min(1).max(10), sharing: z.boolean().optional(), active: z.boolean().optional() })).optional(),
  showOnWebsite: z.boolean().optional(),
});

catalogRouter.get('/hotels', ah(async (req, res) => {
  const city = req.query.city as string | undefined;
  res.json({ hotels: await HotelModel.find((city ? { city } : {}) as Record<string, unknown>).sort({ city: 1, name: 1 }).lean() });
}));

catalogRouter.get('/hotels/:id', ah(async (req, res) => {
  const hotel = await HotelModel.findById(objectId.parse(req.params.id)).lean();
  if (!hotel) throw notFound('Hotel');
  const rates = await HotelRateModel.find({ hotel: hotel._id }).sort({ from: 1 }).populate('vendor', 'companyName').lean();
  res.json({ hotel, rates });
}));

catalogRouter.post('/hotels', ah(async (req, res) => {
  const body = hotelBody.parse(req.body);
  const hotel = await HotelModel.create({ ...body, slug: slugify(body.slug || body.name) });
  await audit(req, 'create', 'hotel', hotel._id, undefined, body);
  res.status(201).json({ hotel });
}));

catalogRouter.patch('/hotels/:id', ah(async (req, res) => {
  const body = hotelBody.partial().parse(req.body);
  const hotel = await HotelModel.findById(objectId.parse(req.params.id));
  if (!hotel) throw notFound('Hotel');
  const before = hotel.toObject();
  hotel.set({ ...body, ...(body.slug && { slug: slugify(body.slug) }) });
  await hotel.save();
  await audit(req, 'update', 'hotel', hotel._id, before, body);
  if (body.occupancies) await refreshPackages({ 'stays.hotel': hotel._id });
  res.json({ hotel });
}));

/** Live breakdown under the full room rate field: no occupancy rate is ever typed by hand. */
catalogRouter.get('/hotels/:id/breakdown', ah(async (req, res) => {
  const hotel = await HotelModel.findById(objectId.parse(req.params.id)).lean();
  if (!hotel) throw notFound('Hotel');
  const full = z.coerce.number().min(0).parse(req.query.fullRoomSar);
  res.json({ breakdown: occupancyBreakdown(full, hotel.occupancies as never) });
}));

const rateBody = z.object({ from: day, to: day, fullRoomSar: tieredPrice, costSar: z.number().min(0).optional() });

catalogRouter.post('/hotels/:id/rates', ah(async (req, res) => {
  const body = rateBody.parse(req.body);
  if (body.to < body.from) throw badRequest('To date must be after From date');
  const hotelId = objectId.parse(req.params.id);
  if (!(await HotelModel.exists({ _id: hotelId }))) throw notFound('Hotel');
  const overlap = await HotelRateModel.exists({ hotel: hotelId, status: { $in: ['published', 'cost_changed'] }, from: { $lte: body.to }, to: { $gte: body.from } });
  if (overlap) throw badRequest('These dates overlap another published season for this hotel');
  const rate = await HotelRateModel.create({ hotel: hotelId, ...body, status: 'published' });
  await audit(req, 'create', 'hotel_rate', rate._id, undefined, body);
  await refreshPackages({ 'stays.hotel': hotelId });
  res.status(201).json({ rate });
}));

catalogRouter.patch('/rates/:id', ah(async (req, res) => {
  const body = rateBody.partial().extend({ status: z.enum(['published', 'pending_pricing', 'not_chosen']).optional() }).parse(req.body);
  const rate = await HotelRateModel.findById(objectId.parse(req.params.id));
  if (!rate) throw notFound('Rate');
  const before = rate.toObject();
  rate.set(body);
  if (rate.status === 'cost_changed' && body.fullRoomSar) rate.status = 'published';
  await rate.save();
  await audit(req, 'update', 'hotel_rate', rate._id, before, body);
  await refreshPackages({ 'stays.hotel': rate.hotel });
  res.json({ rate });
}));

catalogRouter.delete('/rates/:id', ah(async (req, res) => {
  const rate = await HotelRateModel.findByIdAndDelete(objectId.parse(req.params.id));
  if (!rate) throw notFound('Rate');
  await audit(req, 'delete', 'hotel_rate', rate._id, rate.toObject());
  await refreshPackages({ 'stays.hotel': rate.hotel });
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Airlines and tickets

catalogRouter.get('/airlines', ah(async (_req, res) => res.json({ airlines: await AirlineModel.find().sort({ name: 1 }).lean() })));
catalogRouter.post('/airlines', ah(async (req, res) => {
  const body = z.object({ name: z.string().min(2), code: z.string().min(2).max(3), logo: z.string().optional(), active: z.boolean().optional() }).parse(req.body);
  const a = await AirlineModel.create(body);
  await audit(req, 'create', 'airline', a._id, undefined, body);
  res.status(201).json({ airline: a });
}));

const fare = z.object({ type: z.enum(['adult', 'child', 'infant']), costPkr: z.number().min(0).optional(), price: tieredPrice });
const leg = z.object({ direction: z.enum(['out', 'return']), flightNo: z.string(), from: z.string().length(3), to: z.string().length(3), departAt: z.iso.datetime({ offset: true }), arriveAt: z.iso.datetime({ offset: true }) });
const ticketBody = z.object({
  airline: objectId,
  groupRef: z.string().optional(),
  pnr: z.string().optional(),
  legs: z.array(leg).min(2),
  fares: z.array(fare).min(1),
  baggage: z.string().optional(),
  seatsTotal: z.number().int().min(1),
  holdHours: z.number().min(2).optional(),
  active: z.boolean().optional(),
});

function ticketDerived(legs: z.infer<typeof leg>[]) {
  const s = ticketSummary(legs);
  return { from: s.departureCity, to: s.arrivalCity, departAt: new Date(legs.filter((l) => l.direction === 'out').sort((a, b) => a.departAt.localeCompare(b.departAt))[0]!.departAt), durationDays: s.durationDays, sector: s.sector };
}

catalogRouter.get('/tickets', ah(async (_req, res) => {
  res.json({ tickets: await TicketModel.find().sort({ departAt: 1 }).populate('airline', 'name code').lean() });
}));

catalogRouter.post('/tickets', ah(async (req, res) => {
  const body = ticketBody.parse(req.body);
  const t = await TicketModel.create({ ...body, ...ticketDerived(body.legs), seatsLeft: body.seatsTotal });
  await audit(req, 'create', 'ticket', t._id, undefined, body);
  res.status(201).json({ ticket: t });
}));

catalogRouter.patch('/tickets/:id', ah(async (req, res) => {
  const body = ticketBody.partial().parse(req.body);
  const t = await TicketModel.findById(objectId.parse(req.params.id));
  if (!t) throw notFound('Ticket');
  const before = t.toObject();
  if (body.seatsTotal !== undefined) {
    const sold = t.seatsTotal - t.seatsLeft;
    if (body.seatsTotal < sold) throw badRequest(`${sold} seats are already held or sold`);
    t.seatsLeft = body.seatsTotal - sold;
  }
  t.set({ ...body, ...(body.legs && ticketDerived(body.legs)) });
  await t.save();
  await audit(req, 'update', 'ticket', t._id, before, body);
  await refreshPackages({ ticket: t._id });
  res.json({ ticket: t });
}));

// ------------------------------------------------------------------ Visa, transport, extras, shirka, representatives

catalogRouter.get('/visa-prices', ah(async (_req, res) => res.json({ visaPrices: await VisaPriceModel.find().lean() })));
catalogRouter.put('/visa-prices', ah(async (req, res) => {
  const body = z.object({ visaType: z.enum(['with_bus', 'without_bus']), passengerType: z.enum(['adult', 'child', 'infant']), currency: z.enum(['SAR', 'PKR']), price: tieredPrice, cost: z.number().optional() }).parse(req.body);
  const v = await VisaPriceModel.findOneAndUpdate({ visaType: body.visaType, passengerType: body.passengerType, vendor: null }, { ...body, active: true }, { upsert: true, returnDocument: 'after' });
  await audit(req, 'upsert', 'visa_price', v._id, undefined, body);
  await refreshPackages({ visaType: body.visaType });
  res.json({ visaPrice: v });
}));

function simpleCrud(path: string, model: { find: Function; create: Function; findByIdAndUpdate: Function }, schema: z.ZodObject, record: string, refresh = false) {
  catalogRouter.get(`/${path}`, ah(async (_req, res) => res.json({ items: await model.find().lean() })));
  catalogRouter.post(`/${path}`, ah(async (req, res) => {
    const body = schema.parse(req.body);
    const doc = await model.create(body);
    await audit(req, 'create', record, doc._id, undefined, body);
    if (refresh) await refreshPackages();
    res.status(201).json({ item: doc });
  }));
  catalogRouter.patch(`/${path}/:id`, ah(async (req, res) => {
    const body = schema.partial().parse(req.body);
    const doc = await model.findByIdAndUpdate(objectId.parse(req.params.id), body, { returnDocument: 'after' });
    if (!doc) throw notFound(record);
    await audit(req, 'update', record, doc._id, undefined, body);
    if (refresh) await refreshPackages();
    res.json({ item: doc });
  }));
}

simpleCrud('vehicles', VehicleModel, z.object({
  name: z.string(), seats: z.number().int().min(1), active: z.boolean().optional(),
  rates: z.array(z.object({ route: z.string(), priceSar: tieredPrice })).optional(),
}), 'vehicle');
simpleCrud('extras', ExtraModel, z.object({
  name: z.string(), currency: z.enum(['SAR', 'PKR']), price: tieredPrice,
  forPackages: z.boolean().optional(), forCalculator: z.boolean().optional(), active: z.boolean().optional(),
}), 'extra', true);
simpleCrud('shirkas', ShirkaModel, z.object({ name: z.string(), logo: z.string().optional(), active: z.boolean().optional() }), 'shirka');
simpleCrud('representatives', RepresentativeModel, z.object({ name: z.string(), city: z.enum(['makkah', 'madinah']), phones: z.array(z.string()).min(1), active: z.boolean().optional() }), 'representative');
