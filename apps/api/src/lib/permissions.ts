import { RoleModel } from '../models/index.js';

/** Areas of the dashboard (spec: Staff roles and permissions). */
export const AREAS = ['catalog', 'rates', 'bookings', 'payments', 'operations', 'agents', 'hajj', 'content', 'reports', 'vendors', 'admin'] as const;
export type Area = (typeof AREAS)[number];
export type Access = 'full' | 'view' | 'none';

export const AREA_LABELS: Record<Area, string> = {
  catalog: 'Packages, hotels, tickets, visa, transport, extras (prices)',
  rates: 'SAR rate, agent price levels, vendor pricing',
  bookings: 'Bookings: accept, reject, cancel',
  payments: 'Payments: verify receipts',
  operations: 'Visa, tickets, vouchers: upload and issue',
  agents: 'B2B agents: approve, assign level',
  hajj: 'Hajj registrations',
  content: 'Website content (banners, pages)',
  reports: 'Reports',
  vendors: 'Vendors and vendor ledger',
  admin: 'Staff, roles, settings, activity log',
};

const F: Access = 'full';
const V: Access = 'view';
const N: Access = 'none';

/** The five built-in roles. Super Admin can change them and create more. */
export const BUILT_IN: Record<string, { name: string; permissions: Record<Area, Access> }> = {
  super_admin: { name: 'Super Admin', permissions: { catalog: F, rates: F, bookings: F, payments: F, operations: F, agents: F, hajj: F, content: F, reports: F, vendors: F, admin: F } },
  sales: { name: 'Sales', permissions: { catalog: V, rates: N, bookings: F, payments: V, operations: V, agents: F, hajj: F, content: N, reports: V, vendors: N, admin: N } },
  accounts: { name: 'Accounts', permissions: { catalog: V, rates: V, bookings: V, payments: F, operations: N, agents: V, hajj: N, content: N, reports: F, vendors: F, admin: N } },
  operations: { name: 'Operations', permissions: { catalog: V, rates: N, bookings: V, payments: N, operations: F, agents: N, hajj: V, content: N, reports: V, vendors: V, admin: N } },
  content: { name: 'Content', permissions: { catalog: N, rates: N, bookings: N, payments: N, operations: N, agents: N, hajj: N, content: F, reports: N, vendors: N, admin: N } },
};

let cache: { at: number; roles: Record<string, Record<Area, Access>> } | undefined;

/** Roles from the database (edited or new), over the built-in ones; cached for 30 seconds. */
export async function roles(): Promise<Record<string, Record<Area, Access>>> {
  if (cache && Date.now() - cache.at < 30_000) return cache.roles;
  const out: Record<string, Record<Area, Access>> = Object.fromEntries(Object.entries(BUILT_IN).map(([k, r]) => [k, r.permissions]));
  for (const r of await RoleModel.find().lean()) out[r.key] = { ...(out[r.key] ?? {}), ...(r.permissions as Record<Area, Access>) };
  // Super Admin always keeps full access, so nobody can lock the office out.
  out.super_admin = BUILT_IN.super_admin!.permissions;
  cache = { at: Date.now(), roles: out };
  return out;
}

export function clearRoleCache() {
  cache = undefined;
}

export async function can(role: string | undefined | null, area: Area, need: 'view' | 'full'): Promise<boolean> {
  if (!role) return false;
  const a = (await roles())[role]?.[area] ?? 'none';
  return need === 'view' ? a !== 'none' : a === 'full';
}
