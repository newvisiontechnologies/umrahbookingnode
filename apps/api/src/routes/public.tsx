import path from 'node:path';
import { Router } from 'express';
import { config } from '../config.js';
import { z } from 'zod';
import { occupancyBreakdown, type Audience } from '@umrah/shared';
import { AirlineModel, BankAccountModel, ExtraModel, HajjRegistrationModel, HotelModel, PackageModel, TicketModel, VehicleModel } from '../models/index.js';
import { company, verifyVoucher } from '../services/documents.js';
import { toPdf } from '../pdf/common.js';
import { HajjAckPdf, QuotePdf } from '../pdf/docs.js';
import { sendPdf } from './admin/documents.js';
import { getSettings } from '../models/settings.js';
import { ah, badRequest, notFound } from '../lib/errors.js';
import { audienceOf, optionalAuth } from '../lib/auth.js';
import { day, objectId, quoteRequest, roomChoice, travellers } from '../lib/validate.js';
import { currentFullRate, hotelOptions, ratePeriodsFor, roomConfigOf } from '../services/hotels.js';
import { buildQuote, ticketFares } from '../services/quote.js';
import { choiceStayCost } from '@umrah/shared';

export const publicRouter = Router();
publicRouter.use(optionalAuth);

const distanceBand = (b?: string) =>
  b === 'under300' ? { distanceM: { $lt: 300 } } : b === '300to700' ? { distanceM: { $gte: 300, $lte: 700 } } : b === 'over700' ? { distanceM: { $gt: 700 } } : b === 'shuttle' ? { shuttle: true } : {};

publicRouter.get('/settings', ah(async (_req, res) => {
  const s = await getSettings();
  const banks = await BankAccountModel.find({ active: true }).lean();
  res.json({
    sarToPkr: s.sarToPkr, minAdvancePercent: s.minAdvancePercent, standardAdvancePercent: s.standardAdvancePercent, contact: s.contact, bankAccounts: banks,
    company: { name: s.company?.name, licenceNo: s.company?.licenceNo },
    content: { banners: (s.content?.banners ?? []).filter((b) => b.active !== false), aboutText: s.content?.aboutText, hajjText: s.content?.hajjText, licences: s.content?.licences ?? [] },
  });
}));

/** Public images uploaded in Website content (banners). */
publicRouter.get('/media/:name', (req, res, next) => {
  const name = String(req.params.name);
  if (!/^[\w-]+\.(png|jpe?g|webp)$/i.test(name)) return next(notFound('Image'));
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.sendFile(path.resolve(config.uploadDir, 'public', name), (err) => err && next(notFound('Image')));
});

// ------------------------------------------------------------------ Hotels

publicRouter.get('/hotels', ah(async (req, res) => {
  const q = z.object({
    city: z.enum(['makkah', 'madinah']).optional(),
    stars: z.coerce.number().int().min(0).max(5).optional(),
    distance: z.enum(['under300', '300to700', 'over700', 'shuttle']).optional(),
    sort: z.enum(['nearest', 'stars', 'price']).default('nearest'),
  }).parse(req.query);
  const filter: Record<string, unknown> = { showOnWebsite: true, reviewStatus: 'approved', ...(q.city && { city: q.city }), ...(q.stars !== undefined && { stars: q.stars }), ...distanceBand(q.distance) };
  const hotels = await HotelModel.find(filter, '-description').lean();
  const periods = await ratePeriodsFor(hotels.map((h) => h._id));
  const settings = await getSettings();
  const audience = audienceOf(req);
  const list = hotels.map((h) => {
    const full = currentFullRate(periods.get(String(h._id)), audience);
    const cfg = roomConfigOf(h);
    const perPersonSar = full !== undefined ? full / (cfg.sharingPersons ?? Math.max(...cfg.roomSizes, 1)) : undefined;
    return { ...h, fromSar: perPersonSar, fromPkr: perPersonSar !== undefined ? Math.round(perPersonSar * settings.sarToPkr) : undefined };
  });
  if (q.sort === 'nearest') list.sort((a, b) => (a.shuttle ? 1e9 : a.distanceM ?? 1e8) - (b.shuttle ? 1e9 : b.distanceM ?? 1e8));
  if (q.sort === 'stars') list.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0));
  if (q.sort === 'price') list.sort((a, b) => (a.fromSar ?? Infinity) - (b.fromSar ?? Infinity));
  res.json({ hotels: list });
}));

/** Room options after the customer enters dates and persons (spec: Hotel-only booking). */
publicRouter.get('/hotels/:id/options', ah(async (req, res) => {
  const q = z.object({ checkIn: day, checkOut: day }).and(travellers).parse(req.query);
  const id = objectId.parse(req.params.id);
  const audience: Audience = audienceOf(req);
  const beds = q.adults + q.childrenWithBed;
  const o = await hotelOptions(id, q.checkIn, q.checkOut, beds, audience);
  const settings = await getSettings();
  const rates = o.rates.nights.map((n) => n.fullRoomSar);
  res.json({
    nights: o.nights,
    missing: o.rates.missing,
    options: o.rates.missing.length ? [] : o.options.map((opt) => {
      const sar = choiceStayCost(opt.choice, beds, rates, o.cfg);
      return { ...opt, totalSar: sar, totalPkr: Math.round(sar * settings.sarToPkr), perPersonPkr: Math.round((sar * settings.sarToPkr) / beds), perNightSar: sar / o.nights };
    }),
  });
}));

publicRouter.get('/hotels/:city/:slug', ah(async (req, res) => {
  const hotel = await HotelModel.findOne({ city: String(req.params.city), slug: String(req.params.slug), showOnWebsite: true } as Record<string, unknown>).lean();
  if (!hotel) throw notFound('Hotel');
  const audience = audienceOf(req);
  const periods = (await ratePeriodsFor([hotel._id])).get(String(hotel._id));
  const full = currentFullRate(periods, audience);
  const settings = await getSettings();
  const [packages, nearby] = await Promise.all([
    PackageModel.find({ status: 'published', 'stays.hotel': hotel._id }, 'title slug category prices.fromPkr durationDays departureCity').lean(),
    HotelModel.find({ _id: { $ne: hotel._id }, city: hotel.city, showOnWebsite: true }, 'name slug city stars distanceM shuttle photos').sort({ distanceM: 1 }).limit(6).lean(),
  ]);
  res.json({
    hotel,
    rates: full !== undefined ? occupancyBreakdown(full, hotel.occupancies as never).map((r) => ({ ...r, perPersonPkr: Math.round(r.perPersonSar * settings.sarToPkr) })) : [],
    packages,
    nearby,
    seo: seoFor(hotel),
  });
}));

// ------------------------------------------------------------------ Packages

publicRouter.get('/packages', ah(async (req, res) => {
  const q = z.object({
    category: z.enum(['economy', '3-star', '4-star', '5-star']).optional(),
    city: z.string().toUpperCase().optional(),
    days: z.coerce.number().int().optional(),
    month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    sort: z.enum(['price_asc', 'price_desc', 'newest']).default('price_asc'),
  }).parse(req.query);
  const filter: Record<string, unknown> = { status: 'published' };
  if (q.category) filter.category = q.category;
  if (q.city) filter.departureCity = q.city;
  if (q.days) filter.durationDays = q.days;
  if (q.month) filter.departDate = { $regex: `^${q.month}` };
  const sort: Record<string, 1 | -1> = q.sort === 'newest' ? { createdAt: -1 } : { 'prices.fromPkr': q.sort === 'price_asc' ? 1 : -1 };
  const pkgs = await PackageModel.find(filter).sort(sort).populate('stays.hotel', 'name city stars distanceM shuttle slug').lean();
  const audience = audienceOf(req);
  res.json({ packages: pkgs.map((p) => ({ ...p, prices: pricesFor(p.prices, audience) })) });
}));

publicRouter.get('/packages/:slug', ah(async (req, res) => {
  const p = await PackageModel.findOne({ slug: String(req.params.slug), status: 'published' })
    .populate('stays.hotel', 'name city stars distanceM shuttle slug photos address')
    .populate({ path: 'ticket', populate: { path: 'airline', select: 'name code logo' } })
    .populate('extras', 'name')
    .lean();
  if (!p) throw notFound('Package');
  res.json({ package: { ...p, prices: pricesFor(p.prices, audienceOf(req)) }, seo: seoFor(p) });
}));

/** Quote for booking a package: room options per stay and, once chosen, the group total. */
publicRouter.post('/packages/by-id/:id/quote', ah(async (req, res) => {
  const body = z.object({ travellers, choices: z.array(roomChoice).optional() }).parse(req.body);
  const p = await PackageModel.findOne({ _id: objectId.parse(req.params.id), status: 'published' }).lean();
  if (!p) throw notFound('Package');
  if (body.choices && body.choices.length !== p.stays.length) throw badRequest('Pick a room option for every hotel stay');
  res.json(await buildQuote({
    ticketId: String(p.ticket),
    travellers: body.travellers,
    stays: p.stays.map((s, i) => ({ city: s.city, hotelId: String(s.hotel), nights: s.nights, choice: body.choices?.[i] })),
    visaType: p.visaType,
    extraIds: (p.extras ?? []).map(String),
  }, audienceOf(req)));
}));

type Prices = { customer?: unknown; agent?: unknown; levels?: Record<string, unknown> | Map<string, unknown> | null; fromPkr?: number | null } | null | undefined;
/** Only the price list this visitor may see. */
function pricesFor(prices: Prices, audience: Audience) {
  if (!prices) return undefined;
  if (audience.kind === 'customer') return { rateCards: prices.customer, fromPkr: prices.fromPkr };
  const levels = prices.levels instanceof Map ? Object.fromEntries(prices.levels) : prices.levels;
  const cards = (audience.levelId && levels?.[audience.levelId]) || prices.agent;
  return { rateCards: cards, publicRateCards: prices.customer, fromPkr: prices.fromPkr };
}

function seoFor(x: { seo?: { metaTitle?: string | null; metaDescription?: string | null } | null; name?: string; title?: string; city?: string; stars?: number | null }) {
  const name = x.name ?? x.title ?? '';
  return {
    title: x.seo?.metaTitle || `${name}${x.city ? ` ${x.city === 'makkah' ? 'Makkah' : 'Madinah'}` : ''} | Umrahbooking.pk`,
    description: x.seo?.metaDescription || `Book ${name}${x.stars ? `, ${x.stars}-star` : ''} for Umrah with Umrahbooking.pk. Prices in PKR, pay by bank transfer.`,
  };
}

// ------------------------------------------------------------------ Tickets

publicRouter.get('/tickets/sectors', ah(async (_req, res) => {
  const sectors = await TicketModel.distinct('sector', { active: true, status: { $in: ['published', 'cost_changed'] }, seatsLeft: { $gt: 0 }, departAt: { $gte: new Date() } });
  const airlines = await AirlineModel.find({ active: true, _id: { $in: await TicketModel.distinct('airline', { active: true, status: { $in: ['published', 'cost_changed'] } }) } }, 'name code logo').lean();
  res.json({ sectors: sectors.sort(), airlines });
}));

publicRouter.get('/tickets', ah(async (req, res) => {
  const q = z.object({ sector: z.string().optional(), date: day.optional(), airline: z.string().optional(), days: z.coerce.number().int().optional() }).parse(req.query);
  const filter: Record<string, unknown> = { active: true, status: { $in: ['published', 'cost_changed'] }, seatsLeft: { $gt: 0 }, departAt: { $gte: new Date() } };
  if (q.sector) filter.sector = { $regex: `^${q.sector.toUpperCase().replace(/[^A-Z-]/g, '')}` };
  if (q.days) filter.durationDays = q.days;
  if (q.airline) {
    const a = await AirlineModel.findOne({ $or: [{ code: q.airline.toUpperCase() }, { name: new RegExp(`^${q.airline.replace(/[^\w ]/g, '')}$`, 'i') }] }).lean();
    filter.airline = a?._id ?? null;
  }
  let nearest = false;
  if (q.date) {
    const start = new Date(`${q.date}T00:00:00Z`);
    const exact = { ...filter, departAt: { $gte: start, $lt: new Date(start.getTime() + 86_400_000) } };
    if (await TicketModel.exists(exact)) Object.assign(filter, exact);
    else {
      nearest = true;
      filter.departAt = { $gte: new Date(start.getTime() - 3 * 86_400_000), $lt: new Date(start.getTime() + 4 * 86_400_000) };
    }
  }
  const tickets = await TicketModel.find(filter, '-fares.costPkr -vendor').sort({ departAt: 1 }).populate('airline', 'name code logo').lean();
  const audience = audienceOf(req);
  res.json({ nearestDates: nearest, tickets: tickets.map((t) => ({ ...t, fares: ticketFares(t, audience) })) });
}));

publicRouter.get('/tickets/:id', ah(async (req, res) => {
  const t = await TicketModel.findOne({ _id: objectId.parse(req.params.id), active: true, status: { $in: ['published', 'cost_changed'] } }, '-fares.costPkr -vendor').populate('airline', 'name code logo').lean();
  if (!t) throw notFound('Ticket');
  const packages = await PackageModel.find({ ticket: t._id, status: 'published' }, 'title slug category prices.fromPkr').lean();
  res.json({ ticket: { ...t, fares: ticketFares(t, audienceOf(req)) }, packages });
}));

// ------------------------------------------------------------------ Calculator

publicRouter.get('/calculator/options', ah(async (_req, res) => {
  const [hotels, vehicles, extras] = await Promise.all([
    HotelModel.find({ showOnWebsite: true, reviewStatus: 'approved' }, 'name city stars distanceM shuttle occupancies').sort({ city: 1, name: 1 }).lean(),
    VehicleModel.find({ active: true }, 'name seats').lean(),
    ExtraModel.find({ active: true, forCalculator: true }, 'name').lean(),
  ]);
  res.json({ hotels, vehicles, extras });
}));

publicRouter.post('/calculator/quote', ah(async (req, res) => {
  const body = quoteRequest.parse(req.body);
  res.json(await buildQuote(body as never, audienceOf(req)));
}));

// ----------------------------------------------------------- Documents anyone can open

/** Voucher verification page (QR code on every voucher). Passport numbers are partly hidden. */
publicRouter.get('/verify/:code', ah(async (req, res) => {
  const code = z.string().regex(/^[\w-]{8,20}$/).parse(req.params.code);
  res.json(await verifyVoucher(code));
}));

/** Umrah Package Quote as a PDF (Download PDF button). */
publicRouter.post('/calculator/quote.pdf', ah(async (req, res) => {
  const body = quoteRequest.parse(req.body);
  const q = await buildQuote(body as never, audienceOf(req));
  const t = body.travellers;
  const people = [`${t.adults} adult${t.adults > 1 ? 's' : ''}`, t.childrenWithBed ? `${t.childrenWithBed} child (bed)` : '', t.childrenNoBed ? `${t.childrenNoBed} child (no bed)` : '', t.infants ? `${t.infants} infant` : ''].filter(Boolean).join(', ');
  const picked = body.stays.every((s) => s.choice) ? body.stays.map((s, i) => (q.stays[i]!.roomOptions as { choice: unknown; label: string }[]).find((o) => JSON.stringify(o.choice) === JSON.stringify(s.choice))?.label).filter(Boolean).join(' / ') : null;
  const buf = await toPdf(
    <QuotePdf d={{
      company: await company(), at: new Date(), from: q.travelDates.from, to: q.travelDates.to, travellers: people,
      ticket: q.ticket ? `${q.ticket.sector} · ${q.ticket.durationDays} days` : null,
      stays: q.stays.map((s) => ({ city: s.city as string, hotelName: s.hotelName as string, nights: s.nights as number, checkIn: s.checkIn as string, checkOut: s.checkOut as string })),
      visa: q.visaType === 'with_bus' ? 'Umrah visa with bus' : 'Umrah visa without bus',
      transport: q.transport.type === 'private' ? `Private ${q.transport.vehicle?.name ?? ''} (${q.transport.vehicle?.routes.map((r) => r.route).join(', ')})` : 'Bus (with visa)',
      extras: q.extras.map((e) => e.name), rateCards: q.rateCards, groupTotal: q.group?.totalPkr, roomLabel: picked,
    }} />,
  );
  sendPdf(res, 'umrah-package-quote', buf, false);
}));

/** Hajj 2028 registration acknowledgement. */
publicRouter.get('/hajj/ack/:code.pdf', ah(async (req, res) => {
  const code = z.string().regex(/^[\w-]{8,20}$/).parse(req.params.code);
  const r = await HajjRegistrationModel.findOne({ ackCode: code }).lean();
  if (!r) throw notFound('Registration');
  const buf = await toPdf(
    <HajjAckPdf d={{ company: await company(), id: String(r._id), at: r.createdAt ?? new Date(), fullName: r.fullName, guardianName: r.guardianName, cnic: r.cnic, phone: r.phone, city: r.city, groupSize: r.groupSize ?? 1, preferredPackage: r.preferredPackage }} />,
  );
  sendPdf(res, 'hajj-2028-registration', buf);
}));
