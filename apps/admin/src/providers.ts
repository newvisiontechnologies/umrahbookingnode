import type { AuthProvider, DataProvider, HttpError } from '@refinedev/core';
import { api, ApiError, getToken, setToken } from './api';

/** Where each dashboard resource lives in the API, and the key its list comes back under. */
const RESOURCES: Record<string, { path: string; list: string; one: string }> = {
  bookings: { path: '/admin/bookings', list: 'bookings', one: 'booking' },
  payments: { path: '/admin/payments', list: 'payments', one: 'payment' },
  hotels: { path: '/admin/catalog/hotels', list: 'hotels', one: 'hotel' },
  tickets: { path: '/admin/catalog/tickets', list: 'tickets', one: 'ticket' },
  airlines: { path: '/admin/catalog/airlines', list: 'airlines', one: 'airline' },
  packages: { path: '/admin/packages', list: 'packages', one: 'package' },
  agents: { path: '/admin/agents', list: 'agents', one: 'agent' },
  hajj: { path: '/admin/hajj', list: 'registrations', one: 'registration' },
  vehicles: { path: '/admin/catalog/vehicles', list: 'items', one: 'item' },
  extras: { path: '/admin/catalog/extras', list: 'items', one: 'item' },
  shirkas: { path: '/admin/catalog/shirkas', list: 'items', one: 'item' },
  representatives: { path: '/admin/catalog/representatives', list: 'items', one: 'item' },
  'bank-accounts': { path: '/admin/bank-accounts', list: 'bankAccounts', one: 'bankAccount' },
  staff: { path: '/admin/staff', list: 'staff', one: 'user' },
  activity: { path: '/admin/activity', list: 'activity', one: 'item' },
  'visa-prices': { path: '/admin/catalog/visa-prices', list: 'visaPrices', one: 'visaPrice' },
};

const res = (r: string) => {
  const x = RESOURCES[r];
  if (!x) throw new Error(`Unknown resource ${r}`);
  return x;
};

const toHttpError = (e: unknown): HttpError => {
  const err = e as ApiError;
  return { message: err.message, statusCode: err.statusCode ?? 500 };
};

const withId = (d: any) => ({ ...d, id: d._id ?? d.id });

export const dataProvider: DataProvider = {
  getApiUrl: () => '',
  getList: async ({ resource, filters }) => {
    const r = res(resource);
    const q = new URLSearchParams();
    for (const f of filters ?? []) if ('field' in f && f.value !== undefined && f.value !== '' && f.value !== null) q.set(f.field, String(f.value));
    try {
      const data = await api(`${r.path}${q.size ? `?${q}` : ''}`);
      const rows = (data[r.list] ?? []).map(withId);
      return { data: rows, total: data.total ?? rows.length };
    } catch (e) { throw toHttpError(e); }
  },
  getOne: async ({ resource, id }) => {
    const r = res(resource);
    try {
      const data = await api(`${r.path}/${id}`);
      return { data: withId({ ...data[r.one], _extra: data }) };
    } catch (e) { throw toHttpError(e); }
  },
  create: async ({ resource, variables }) => {
    const r = res(resource);
    try {
      const data = await api(r.path, { method: 'POST', body: JSON.stringify(variables) });
      return { data: withId(data[r.one] ?? data) };
    } catch (e) { throw toHttpError(e); }
  },
  update: async ({ resource, id, variables }) => {
    const r = res(resource);
    try {
      const data = await api(`${r.path}/${id}`, { method: 'PATCH', body: JSON.stringify(variables) });
      return { data: withId(data[r.one] ?? data) };
    } catch (e) { throw toHttpError(e); }
  },
  deleteOne: async ({ resource, id }) => {
    const r = res(resource);
    try {
      await api(`${r.path}/${id}`, { method: 'DELETE' });
      return { data: { id } as any };
    } catch (e) { throw toHttpError(e); }
  },
};

export const authProvider: AuthProvider = {
  login: async ({ login, password }) => {
    try {
      const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) });
      if (r.user.type !== 'staff') return { success: false, error: { name: 'Not staff', message: 'This login is not a staff account' } };
      setToken(r.token);
      return { success: true, redirectTo: '/' };
    } catch (e) {
      return { success: false, error: { name: 'Login failed', message: (e as Error).message } };
    }
  },
  logout: async () => {
    setToken(null);
    return { success: true, redirectTo: '/login' };
  },
  check: async () => {
    if (!getToken()) return { authenticated: false, redirectTo: '/login' };
    try {
      const r = await api('/auth/me');
      return r.user?.type === 'staff' ? { authenticated: true } : { authenticated: false, redirectTo: '/login', logout: true };
    } catch {
      return { authenticated: false, redirectTo: '/login', logout: true };
    }
  },
  getIdentity: async () => {
    try {
      const r = await api('/auth/me');
      return { id: r.user.id, name: r.user.name, role: r.user.role };
    } catch { return null; }
  },
  getPermissions: async () => {
    try { return (await api('/auth/me')).user.role; } catch { return null; }
  },
  onError: async (error) => (error?.statusCode === 401 ? { logout: true, redirectTo: '/login' } : {}),
};
