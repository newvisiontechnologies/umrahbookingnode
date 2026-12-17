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
