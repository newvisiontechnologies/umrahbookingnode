import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ActivityLogModel, BankAccountModel, CurrencyRateModel, PriceLevelModel, UserModel } from '../../models/index.js';
import { getSettings } from '../../models/settings.js';
import { ah, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { normaliseMobile } from '../../lib/refs.js';
import { objectId } from '../../lib/validate.js';
import { refreshPackages } from '../../services/packages.js';
import { STAFF_ROLES } from '@umrah/shared';

export const settingsRouter = Router();

settingsRouter.get('/settings', requireStaff('rates'), ah(async (_req, res) => {
  res.json({ settings: await getSettings(), rateHistory: await CurrencyRateModel.find().sort({ at: -1 }).limit(50).lean() });
}));

/** Changing the SAR rate updates every SAR-based price at once; existing bookings keep their locked rate. */
settingsRouter.patch('/settings', requireStaff('rates'), ah(async (req, res) => {
  const body = z.object({
    sarToPkr: z.number().min(1).max(1000).optional(),
    roundingPkr: z.number().int().min(0).optional(),
    minAdvancePercent: z.number().min(0).max(100).optional(),
    standardAdvancePercent: z.number().min(0).max(100).optional(),
    maxSeatHoldHours: z.number().min(2).optional(),
    balanceDueDaysBeforeDeparture: z.number().int().min(0).optional(),
    contact: z.object({ phone: z.string(), whatsapp: z.string(), email: z.string(), address: z.string(), officeHours: z.string() }).partial().optional(),
  }).parse(req.body);
  const s = await getSettings();
  const before = s.toObject();
  s.set(body);
  await s.save();
  if (body.sarToPkr && body.sarToPkr !== before.sarToPkr) await CurrencyRateModel.create({ rate: body.sarToPkr, setBy: req.user!.id });
  await audit(req, 'update', 'settings', s._id, before, body);
  const refreshed = body.sarToPkr || body.roundingPkr !== undefined ? await refreshPackages() : 0;
  res.json({ settings: s, packagesRefreshed: refreshed });
}));

settingsRouter.get('/bank-accounts', requireStaff('payments'), ah(async (_req, res) => res.json({ bankAccounts: await BankAccountModel.find().lean() })));
const bank = z.object({ bankName: z.string(), accountTitle: z.string(), accountNo: z.string(), iban: z.string().optional(), branch: z.string().optional(), active: z.boolean().optional() });
settingsRouter.post('/bank-accounts', requireStaff('admin'), ah(async (req, res) => {
  const b = await BankAccountModel.create(bank.parse(req.body));
  await audit(req, 'create', 'bank_account', b._id);
  res.status(201).json({ bankAccount: b });
}));
settingsRouter.patch('/bank-accounts/:id', requireStaff('admin'), ah(async (req, res) => {
  const b = await BankAccountModel.findByIdAndUpdate(objectId.parse(req.params.id), bank.partial().parse(req.body), { returnDocument: 'after' });
  if (!b) throw notFound('Bank account');
  await audit(req, 'update', 'bank_account', b._id);
  res.json({ bankAccount: b });
}));

settingsRouter.post('/price-levels', requireStaff('rates'), ah(async (req, res) => {
  const lvl = await PriceLevelModel.create(z.object({ name: z.string().min(2) }).parse(req.body));
  await audit(req, 'create', 'price_level', lvl._id);
  res.status(201).json({ level: lvl });
}));

settingsRouter.get('/staff', requireStaff('admin'), ah(async (_req, res) => res.json({ staff: await UserModel.find({ type: 'staff' }).lean() })));
settingsRouter.post('/staff', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({ name: z.string(), mobile: z.string(), email: z.email().optional(), role: z.enum(STAFF_ROLES), password: z.string().min(10) }).parse(req.body);
  const u = await UserModel.create({ name: body.name, mobile: normaliseMobile(body.mobile), email: body.email, role: body.role, type: 'staff', passwordHash: await bcrypt.hash(body.password, 10) });
  await audit(req, 'create', 'staff', u._id, undefined, { name: body.name, role: body.role });
  res.status(201).json({ user: { id: u._id, name: u.name, role: u.role } });
}));

settingsRouter.get('/activity', requireStaff('admin'), ah(async (_req, res) => {
  res.json({ activity: await ActivityLogModel.find().sort({ at: -1 }).limit(200).populate('staff', 'name').lean() });
}));
