/** Customers (list, search, booking history, block) and Website content. */
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { BookingModel, UserModel } from '../../models/index.js';
import { getSettings } from '../../models/settings.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { objectId, page } from '../../lib/validate.js';
import { config } from '../../config.js';
import { balanceOf } from '../../services/bookings.js';

export const peopleRouter = Router();

peopleRouter.get('/customers', requireStaff('bookings'), ah(async (req, res) => {
  const q = page.extend({ search: z.string().max(60).optional(), status: z.enum(['active', 'blocked']).optional() }).parse(req.query);
  const filter: Record<string, unknown> = { type: 'customer' };
  if (q.status) filter.status = q.status;
  if (q.search) {
    const digits = q.search.replace(/\D/g, '');
    filter.$or = [{ name: { $regex: q.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, ...(digits.length >= 4 ? [{ mobile: { $regex: digits.slice(-9) } }] : []), { email: q.search.toLowerCase() }];
  }
  const [users, total] = await Promise.all([
    UserModel.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    UserModel.countDocuments(filter),
  ]);
  const stats = await BookingModel.aggregate([
    { $match: { user: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$user', bookings: { $sum: 1 }, totalPkr: { $sum: { $cond: [{ $in: ['$status', ['rejected', 'expired', 'cancelled']] }, 0, '$totalPkr'] } }, last: { $max: '$createdAt' } } },
  ]);
  res.json({ customers: users.map((u) => ({ ...u, ...(stats.find((s) => String(s._id) === String(u._id)) ?? { bookings: 0, totalPkr: 0 }) })), total, page: q.page });
}));

peopleRouter.get('/customers/:id', requireStaff('bookings'), ah(async (req, res) => {
  const u = await UserModel.findOne({ _id: objectId.parse(req.params.id), type: 'customer' }).lean();
  if (!u) throw notFound('Customer');
  const bookings = await BookingModel.find({ user: u._id }, 'ref type status totalPkr paidPkr departDate createdAt').sort({ createdAt: -1 }).lean();
  res.json({ customer: u, bookings: bookings.map((b) => ({ ...b, balancePkr: balanceOf(b) })) });
}));

peopleRouter.post('/customers/:id/status', requireStaff('bookings'), ah(async (req, res) => {
  const { status } = z.object({ status: z.enum(['active', 'blocked']) }).parse(req.body);
  const u = await UserModel.findOneAndUpdate({ _id: objectId.parse(req.params.id), type: 'customer' }, { status }, { returnDocument: 'after' });
  if (!u) throw notFound('Customer');
  await audit(req, `customer:${status}`, 'user', u._id);
  res.json({ customer: u });
}));

// ------------------------------------------------------------------ Website content

peopleRouter.get('/content', requireStaff('content'), ah(async (_req, res) => {
  const s = await getSettings();
  res.json({ content: s.content ?? {}, contact: s.contact ?? {} });
}));

peopleRouter.put('/content', requireStaff('content'), ah(async (req, res) => {
  const body = z.object({
    banners: z.array(z.object({ title: z.string().max(120), subtitle: z.string().max(240).optional(), image: z.string().max(200).optional(), link: z.string().max(200).optional(), active: z.boolean().default(true) })).max(10).optional(),
    aboutText: z.string().max(20000).optional(),
    hajjText: z.string().max(20000).optional(),
    licences: z.array(z.string().max(120)).max(10).optional(),
    contact: z.object({ phone: z.string(), whatsapp: z.string(), email: z.string(), address: z.string(), officeHours: z.string() }).partial().optional(),
  }).parse(req.body);
  const s = await getSettings();
  const before = { content: s.content, contact: s.contact };
  const { contact, ...content } = body;
  for (const [k, v] of Object.entries(content)) s.set(`content.${k}`, v);
  if (contact) for (const [k, v] of Object.entries(contact)) s.set(`contact.${k}`, v);
  await s.save();
  await audit(req, 'update', 'website_content', s._id, before, body);
  res.json({ content: s.content, contact: s.contact });
}));

/** Banner and page images are public: saved in the public content folder. */
const contentDir = path.resolve(config.uploadDir, 'public');
fs.mkdirSync(contentDir, { recursive: true });
const images = multer({
  storage: multer.diskStorage({ destination: contentDir, filename: (_r, f, cb) => cb(null, `${crypto.randomUUID()}${path.extname(f.originalname).toLowerCase().slice(0, 6)}`) }),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => (['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype) ? cb(null, true) : cb(badRequest('Only JPG, PNG or WEBP images'))),
});
peopleRouter.post('/content/images', requireStaff('content'), images.single('image'), ah(async (req, res) => {
  if (!req.file) throw badRequest('Attach an image');
  res.status(201).json({ url: `/v1/media/${req.file.filename}` });
}));
