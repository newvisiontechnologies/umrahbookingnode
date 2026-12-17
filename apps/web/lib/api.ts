export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

function token(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return localStorage.getItem('ub_token') ?? undefined;
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem('ub_token', t);
  else localStorage.removeItem('ub_token');
}

export function isLoggedIn() {
  return !!token();
}

/** Calls the API. On the server pages revalidate every minute, so prices stay fresh. */
export async function api<T>(path: string, init: RequestInit & { revalidate?: number } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    ...(typeof window === 'undefined' ? { next: { revalidate: init.revalidate ?? 60 } } : { cache: 'no-store' as const }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong', data.details);
  return data as T;
}

/** Server-side fetch that returns undefined instead of failing the page when the API is down. */
export async function tryApi<T>(path: string): Promise<T | undefined> {
  try {
    return await api<T>(path);
  } catch {
    return undefined;
  }
}

/** Fetch a file (PDF) from the API with the login token and open or save it. */
export async function openFile(path: string, init: RequestInit = {}, filename?: string) {
  const headers = new Headers(init.headers);
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, cache: 'no-store' });
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error ?? 'Could not open the file');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  else a.target = '_blank';
  a.rel = 'noopener';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Full address of a file the API serves, such as an uploaded banner (/v1/media/...). */
export function mediaUrl(path?: string) {
  if (!path || /^https?:/.test(path)) return path;
  return API_URL.replace(/\/v1$/, '') + path;
}

export type SiteContent = { banners: { title?: string; subtitle?: string; image?: string; link?: string }[]; aboutText?: string; hajjText?: string; licences: string[] };
