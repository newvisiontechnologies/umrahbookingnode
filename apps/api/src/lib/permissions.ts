import type { StaffRole } from '@umrah/shared';

/** Areas of the dashboard (spec: Staff roles and permissions). */
export type Area = 'catalog' | 'rates' | 'bookings' | 'payments' | 'operations' | 'agents' | 'hajj' | 'content' | 'reports' | 'vendors' | 'admin';
export type Access = 'full' | 'view' | 'none';

const F: Access = 'full';
const V: Access = 'view';
const N: Access = 'none';

export const PERMISSIONS: Record<Area, Record<StaffRole, Access>> = {
  catalog: { super_admin: F, sales: V, accounts: V, operations: V, content: N },
  rates: { super_admin: F, sales: N, accounts: V, operations: N, content: N },
  bookings: { super_admin: F, sales: F, accounts: V, operations: V, content: N },
  payments: { super_admin: F, sales: V, accounts: F, operations: N, content: N },
  operations: { super_admin: F, sales: V, accounts: N, operations: F, content: N },
  agents: { super_admin: F, sales: F, accounts: V, operations: N, content: N },
  hajj: { super_admin: F, sales: F, accounts: N, operations: V, content: N },
  content: { super_admin: F, sales: N, accounts: N, operations: N, content: F },
  reports: { super_admin: F, sales: V, accounts: F, operations: V, content: N },
  vendors: { super_admin: F, sales: N, accounts: F, operations: V, content: N },
  admin: { super_admin: F, sales: N, accounts: N, operations: N, content: N },
};

export function can(role: StaffRole | undefined | null, area: Area, need: 'view' | 'full'): boolean {
  if (!role) return false;
  const a = PERMISSIONS[area][role];
  return need === 'view' ? a !== 'none' : a === 'full';
}
