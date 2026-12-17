import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { OtpModel, UserModel, AgentModel } from '../models/index.js';
import { ah, badRequest, unauthorized } from '../lib/errors.js';
import { normaliseMobile, otpCode } from '../lib/refs.js';
import { notify } from '../lib/notify.js';
import { requireAuth, signToken } from '../lib/auth.js';
import { config } from '../config.js';
import { mobile } from '../lib/validate.js';

export const authRouter = Router();

// Login and code attempts are limited, to stop password and code guessing (not /me).
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.env === 'test' ? 10_000 : 20, standardHeaders: true, legacyHeaders: false });

/** Customers log in with their mobile number and a one-time code (SMS or WhatsApp). */
authRouter.post('/otp/request', limiter, ah(async (req, res) => {
  const { mobile: m } = z.object({ mobile }).parse(req.body);
  const phone = normaliseMobile(m);
  const code = otpCode();
  await OtpModel.deleteMany({ mobile: phone });
  await OtpModel.create({ mobile: phone, codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + config.otpTtlMinutes * 60_000) });
  await notify('otp', { mobile: phone }, { code }, { channels: ['sms', 'whatsapp'] });
  res.json({ sent: true, ...(config.isProd ? {} : { devCode: code }) });
}));

authRouter.post('/otp/verify', limiter, ah(async (req, res) => {
  const body = z.object({ mobile, code: z.string().length(6), name: z.string().min(2).optional(), email: z.email().optional() }).parse(req.body);
  const phone = normaliseMobile(body.mobile);
  const otp = await OtpModel.findOne({ mobile: phone });
  if (!otp || otp.expiresAt < new Date()) throw unauthorized('Code expired, please ask for a new one');
  if (otp.attempts >= 5) throw unauthorized('Too many attempts, please ask for a new code');
  if (!(await bcrypt.compare(body.code, otp.codeHash))) {
    otp.attempts += 1;
    await otp.save();
    throw unauthorized('Wrong code');
  }
  await otp.deleteOne();
  let user = await UserModel.findOne({ mobile: phone });
  if (!user) {
    user = await UserModel.create({ name: body.name ?? 'Customer', mobile: phone, email: body.email, type: 'customer' });
  }
  if (user.status !== 'active') throw unauthorized('This account is blocked');
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(String(user._id)), user: publicUser(user) });
}));

/** Staff, agents and partners (vendors) log in with mobile or email and a password. */
authRouter.post('/login', limiter, ah(async (req, res) => {
  const body = z.object({ login: z.string().min(3), password: z.string().min(6) }).parse(req.body);
  const login = body.login.includes('@') ? { email: body.login.toLowerCase() } : { mobile: normaliseMobile(body.login) };
  const user = await UserModel.findOne(login).select('+passwordHash');
  if (!user?.passwordHash || !(await bcrypt.compare(body.password, user.passwordHash))) throw unauthorized('Wrong login or password');
  if (user.status !== 'active') throw unauthorized('This account is blocked');
  if (user.type === 'agent') {
    const a = await AgentModel.findOne({ user: user._id }).lean();
    if (a?.status !== 'approved') throw unauthorized(a?.status === 'pending' ? 'Your agent account is waiting for approval' : 'Your agent account is not active');
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(String(user._id)), user: publicUser(user) });
}));

authRouter.get('/me', requireAuth, ah(async (req, res) => {
  res.json({ user: req.user });
}));

authRouter.post('/password', requireAuth, ah(async (req, res) => {
  const { password } = z.object({ password: z.string().min(8) }).parse(req.body);
  if (!req.user) throw badRequest('No user');
  await UserModel.updateOne({ _id: req.user.id }, { passwordHash: await bcrypt.hash(password, 10) });
  res.json({ ok: true });
}));

function publicUser(u: { _id: unknown; name: string; mobile: string; email?: string | null; type: string; role?: string | null }) {
  return { id: String(u._id), name: u.name, mobile: u.mobile, email: u.email, type: u.type, role: u.role };
}
