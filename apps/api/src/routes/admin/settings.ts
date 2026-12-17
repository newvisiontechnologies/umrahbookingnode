import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { RoleModel, ActivityLogModel, BankAccountModel, CurrencyRateModel, NotificationModel, NotificationTemplateModel, PriceLevelModel, UserModel } from '../../models/index.js';
import { allDefaults, EVENT_LABELS } from '../../lib/templates.js';
import { providers } from '../../lib/providers.js';
import { notify } from '../../lib/notify.js';
import { getSettings } from '../../models/settings.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { AREAS, AREA_LABELS, BUILT_IN, clearRoleCache, roles } from '../../lib/permissions.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { normaliseMobile } from '../../lib/refs.js';
import { objectId } from '../../lib/validate.js';
import { refreshPackages } from '../../services/packages.js';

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
    company: z.object({ name: z.string().min(2), licenceNo: z.string(), ntn: z.string() }).partial().optional(),
    staffAlerts: z.object({ mobiles: z.array(z.string()).max(10), emails: z.array(z.email()).max(10) }).partial().optional(),
    voucherNotes: z.string().max(3000).optional(),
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
  const body = z.object({ name: z.string(), mobile: z.string(), email: z.email().optional(), role: z.string(), password: z.string().min(10) }).parse(req.body);
  if (!(await roles())[body.role]) throw badRequest('Unknown role');
  const u = await UserModel.create({ name: body.name, mobile: normaliseMobile(body.mobile), email: body.email, role: body.role, type: 'staff', passwordHash: await bcrypt.hash(body.password, 10) });
  await audit(req, 'create', 'staff', u._id, undefined, { name: body.name, role: body.role });
  res.status(201).json({ user: { id: u._id, name: u.name, role: u.role } });
}));

settingsRouter.patch('/staff/:id', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({ name: z.string().min(2), email: z.email(), role: z.string(), status: z.enum(['active', 'blocked']), password: z.string().min(10) }).partial().parse(req.body);
  if (body.role && !(await roles())[body.role]) throw badRequest('Unknown role');
  const u = await UserModel.findOne({ _id: objectId.parse(req.params.id), type: 'staff' });
  if (!u) throw notFound('Staff member');
  if (String(u._id) === req.user!.id && (body.status === 'blocked' || (body.role && body.role !== u.role))) throw badRequest('You cannot block yourself or change your own role');
  const { password, ...rest } = body;
  u.set(rest);
  if (password) u.passwordHash = await bcrypt.hash(password, 10);
  await u.save();
  await audit(req, 'update', 'staff', u._id, undefined, { ...rest, password: password ? '(changed)' : undefined });
  res.json({ user: { id: u._id, name: u.name, role: u.role, status: u.status } });
}));

/** Roles and what each can do; Super Admin edits them and creates more. */
settingsRouter.get('/roles', requireStaff('admin'), ah(async (_req, res) => {
  const all = await roles();
  const saved = await RoleModel.find().lean();
  res.json({
    areas: AREAS.map((a) => ({ key: a, label: AREA_LABELS[a] })),
    roles: Object.entries(all).map(([key, permissions]) => ({ key, name: saved.find((r) => r.key === key)?.name ?? BUILT_IN[key]?.name ?? key, builtIn: key in BUILT_IN, locked: key === 'super_admin', permissions })),
  });
}));

settingsRouter.put('/roles/:key', requireStaff('admin'), ah(async (req, res) => {
  const key = z.string().regex(/^[a-z][a-z0-9_]{1,30}$/).parse(req.params.key);
  if (key === 'super_admin') throw badRequest('Super Admin always has full access');
  const body = z.object({ name: z.string().min(2), permissions: z.partialRecord(z.enum(AREAS), z.enum(['full', 'view', 'none'])) }).parse(req.body);
  const r = await RoleModel.findOneAndUpdate({ key }, { key, name: body.name, permissions: body.permissions }, { upsert: true, returnDocument: 'after' });
  clearRoleCache();
  await audit(req, 'upsert', 'role', r._id, undefined, body);
  res.json({ role: r });
}));

settingsRouter.get('/activity', requireStaff('admin'), ah(async (_req, res) => {
  res.json({ activity: await ActivityLogModel.find().sort({ at: -1 }).limit(200).populate('staff', 'name').lean() });
}));

// ------------------------------------------------------------------ Notifications

/** Every template: the saved wording where staff changed it, otherwise the default. */
settingsRouter.get('/notification-templates', requireStaff('admin'), ah(async (_req, res) => {
  const saved = await NotificationTemplateModel.find().lean();
  const p = providers();
  res.json({
    events: EVENT_LABELS,
    providers: { whatsapp: p.whatsapp.ready, sms: p.sms.ready, email: p.email.ready, push: p.push.ready },
    templates: allDefaults().map((d) => {
      const s = saved.find((x) => x.event === d.event && x.channel === d.channel);
      return s ? { ...d, subject: s.subject, body: s.body, active: s.active, edited: true } : { ...d, active: true, edited: false };
    }),
  });
}));

settingsRouter.put('/notification-templates', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({ event: z.string(), channel: z.enum(['whatsapp', 'sms', 'email', 'push', 'staff']), subject: z.string().max(200).optional(), body: z.string().min(3).max(2000), active: z.boolean().default(true) }).parse(req.body);
  const t = await NotificationTemplateModel.findOneAndUpdate({ event: body.event, channel: body.channel }, body, { upsert: true, returnDocument: 'after' });
  await audit(req, 'update', 'notification_template', t._id, undefined, body);
  res.json({ template: t });
}));

settingsRouter.delete('/notification-templates', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({ event: z.string(), channel: z.string() }).parse(req.body);
  await NotificationTemplateModel.deleteOne({ event: body.event, channel: body.channel } as Record<string, unknown>);
  await audit(req, 'reset', 'notification_template', undefined, undefined, body);
  res.json({ ok: true });
}));

settingsRouter.get('/notifications', requireStaff('admin'), ah(async (req, res) => {
  const status = z.enum(['queued', 'sent', 'failed', 'skipped']).optional().parse(req.query.status);
  res.json({ notifications: await NotificationModel.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(200).lean() });
}));

/** Send a test message to check a provider. */
settingsRouter.post('/notifications/test', requireStaff('admin'), ah(async (req, res) => {
  const body = z.object({ mobile: z.string().optional(), email: z.email().optional() }).parse(req.body);
  await notify('otp', { mobile: body.mobile ? normaliseMobile(body.mobile) : undefined, email: body.email, userId: req.user!.id }, { code: '123456' });
  res.json({ queued: true });
}));
