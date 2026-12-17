export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/v1';
/** Staff and partners keep separate logins in the same browser. */
const key = () => (window.location.pathname.startsWith('/partner') ? 'ub_partner_token' : 'ub_staff_token');

export const getToken = () => localStorage.getItem(key());
export const setToken = (t: string | null) => (t ? localStorage.setItem(key(), t) : localStorage.removeItem(key()));

export class ApiError extends Error {
  statusCode: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = status;
    this.details = details;
  }
}

export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const t = getToken();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const missing = (data.details as { missing?: string[] } | undefined)?.missing;
    throw new ApiError(res.status, missing?.length ? `${data.error}: ${missing.join(', ')}` : data.error ?? 'Something went wrong', data.details);
  }
  return data as T;
}

export const post = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const put = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(body) });

/** Open a private upload (receipt, document) in a new tab using the staff token. */
export async function openFile(stored: string) {
  const res = await fetch(`${API_URL}/admin/files/${stored}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('File not found');
  window.open(URL.createObjectURL(await res.blob()), '_blank');
}

export const del = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'DELETE', body: body === undefined ? undefined : JSON.stringify(body) });
export const upload = <T = any>(path: string, form: FormData) => api<T>(path, { method: 'POST', body: form });

async function blobOf(path: string) {
  const res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not open the file');
  return res.blob();
}

/** Open a PDF from the API (voucher, invoice, report) in a new tab. */
export async function openPdf(path: string) {
  const w = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await blobOf(path));
    if (w) w.location.href = url;
    else window.location.href = url;
  } catch (e) {
    w?.close();
    throw e;
  }
}

/** Download an Excel or PDF export. */
export async function download(path: string, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await blobOf(path));
  a.download = filename;
  a.click();
}
