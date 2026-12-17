import { Router } from 'express';
import { z } from 'zod';
import { PackageModel } from '../../models/index.js';
import { slugify } from '../../models/common.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { objectId } from '../../lib/validate.js';
import { computePackagePrices } from '../../services/packages.js';

export const packagesRouter = Router();
packagesRouter.use(requireStaff('catalog'));

const body = z.object({
  title: z.string().min(3),
  slug: z.string().optional(),
  category: z.enum(['economy', '3-star', '4-star', '5-star']),
  images: z.array(z.object({ url: z.string(), alt: z.string().optional() })).optional(),
  inclusions: z.array(z.string()).optional(),
  visaInfo: z.string().optional(),
  visaType: z.enum(['with_bus', 'without_bus']),
  ticket: objectId,
  stays: z.array(z.object({ city: z.enum(['makkah', 'madinah']), hotel: objectId, nights: z.number().int().min(1) })).min(1),
  extras: z.array(objectId).optional(),
  seo: z.object({ metaTitle: z.string().optional(), metaDescription: z.string().optional(), focusKeyword: z.string().optional(), ogImage: z.string().optional() }).optional(),
});

packagesRouter.get('/', ah(async (_req, res) => {
  res.json({ packages: await PackageModel.find().sort({ createdAt: -1 }).populate('stays.hotel', 'name city').lean() });
}));

packagesRouter.get('/:id', ah(async (req, res) => {
  const p = await PackageModel.findById(objectId.parse(req.params.id)).populate('stays.hotel', 'name city').lean();
  if (!p) throw notFound('Package');
  res.json({ package: p });
}));

/** Live preview on Create Package: remaining nights, check-in dates and prices, nothing saved. */
packagesRouter.post('/preview', ah(async (req, res) => {
  const b = body.partial({ title: true, category: true }).parse(req.body);
  const pkg = new PackageModel({ ...b, title: b.title ?? 'Preview', slug: 'preview', stays: b.stays.map((s, order) => ({ ...s, order })) });
  const r = await computePackagePrices(pkg);
  res.json({
    ticket: r.ticket,
    stays: r.schedule.stays.map((s) => ({ order: s.order, city: s.stay.city, nights: s.stay.nights, checkIn: s.checkIn, checkOut: s.checkOut })),
    remainingNights: r.schedule.remaining, warnings: r.schedule.warnings, errors: r.schedule.errors, missingDates: r.missing,
    prices: { customer: pkg.prices?.customer, agent: pkg.prices?.agent },
  });
}));

/** Create Package: save as draft; travel details and prices fill in automatically. */
packagesRouter.post('/', ah(async (req, res) => {
  const b = body.parse(req.body);
  const pkg = new PackageModel({ ...b, slug: slugify(b.slug || b.title), stays: b.stays.map((s, order) => ({ ...s, order })), status: 'draft' });
  const r = await computePackagePrices(pkg);
  await pkg.save();
  await audit(req, 'create', 'package', pkg._id, undefined, b);
  res.status(201).json({ package: pkg, remainingNights: r.schedule.remaining, warnings: r.schedule.warnings, errors: r.schedule.errors, missingDates: r.missing });
}));

packagesRouter.patch('/:id', ah(async (req, res) => {
  const b = body.partial().parse(req.body);
  const pkg = await PackageModel.findById(objectId.parse(req.params.id));
  if (!pkg) throw notFound('Package');
  const before = pkg.toObject();
  pkg.set({ ...b, ...(b.slug && { slug: slugify(b.slug) }), ...(b.stays && { stays: b.stays.map((s, order) => ({ ...s, order })) }) });
  const r = await computePackagePrices(pkg);
  if (pkg.status === 'published' && !r.schedule.publishable) pkg.status = 'draft';
  await pkg.save();
  await audit(req, 'update', 'package', pkg._id, before, b);
  res.json({ package: pkg, remainingNights: r.schedule.remaining, warnings: r.schedule.warnings, errors: r.schedule.errors, missingDates: r.missing });
}));

/** Published only when remaining nights = 0 and every night has a rate. */
packagesRouter.post('/:id/status', ah(async (req, res) => {
  const { status } = z.object({ status: z.enum(['draft', 'published', 'hidden']) }).parse(req.body);
  const pkg = await PackageModel.findById(objectId.parse(req.params.id));
  if (!pkg) throw notFound('Package');
  if (status === 'published') {
    const r = await computePackagePrices(pkg);
    if (r.schedule.remaining !== 0) throw badRequest(`${r.schedule.remaining} hotel night(s) still to add`);
    if (r.schedule.errors.length) throw badRequest(r.schedule.errors.join('; '));
    if (r.missing.length) throw badRequest('Some hotel nights have no rate', { missing: r.missing });
  }
  pkg.status = status;
  await pkg.save();
  await audit(req, `status:${status}`, 'package', pkg._id);
  res.json({ package: pkg });
}));
