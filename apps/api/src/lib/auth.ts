import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import type { Audience, StaffRole, UserType } from '@umrah/shared';
import { config } from '../config.js';
import { forbidden, unauthorized } from './errors.js';
import { can, type Area } from './permissions.js';
import { AgentModel, UserModel } from '../models/index.js';

export interface AuthUser {
  id: string;
  type: UserType;
  role?: StaffRole | string;
  name: string;
  mobile: string;
  agentId?: string;
  priceLevelId?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
}

async function loadUser(token: string): Promise<AuthUser | undefined> {
  let sub: string;
  try {
    sub = (jwt.verify(token, config.jwtSecret) as jwt.JwtPayload).sub as string;
  } catch {
    return undefined;
  }
  const u = await UserModel.findById(sub).lean();
  if (!u || u.status !== 'active') return undefined;
  const out: AuthUser = { id: String(u._id), type: u.type, role: u.role ?? undefined, name: u.name, mobile: u.mobile };
  if (u.type === 'agent') {
    const a = await AgentModel.findOne({ user: u._id }).lean();
    if (!a || a.status !== 'approved') return undefined;
    out.agentId = String(a._id);
    out.priceLevelId = a.priceLevel ? String(a.priceLevel) : undefined;
  }
  return out;
}

function bearer(req: Request): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7) : undefined;
}

/** Reads the token when present; anonymous visitors continue as customers. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const t = bearer(req);
    if (t) req.user = await loadUser(t);
    next();
  } catch (e) {
    next(e);
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const t = bearer(req);
    const u = t ? await loadUser(t) : undefined;
    if (!u) return next(unauthorized());
    req.user = u;
    next();
  } catch (e) {
    next(e);
  }
}

export function requireType(...types: UserType[]) {
  return (req: Request, _res: Response, next: NextFunction) =>
    req.user && types.includes(req.user.type) ? next() : next(forbidden());
}

/** Staff only, with at least `need` access to the area. GET needs view, writes need full. */
export function requireStaff(area: Area) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const u = req.user;
    if (!u || u.type !== 'staff') return next(forbidden());
    const need = req.method === 'GET' ? 'view' : 'full';
    can(u.role, area, need).then((ok) => (ok ? next() : next(forbidden())), next);
  };
}

/** Which prices this visitor sees. */
export function audienceOf(req: Request): Audience {
  if (req.user?.type === 'agent') return { kind: 'agent', levelId: req.user.priceLevelId ?? null };
  return { kind: 'customer' };
}
