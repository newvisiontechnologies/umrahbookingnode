import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** API address: EXPO_PUBLIC_API_URL in development, app.json extra.apiUrl in store builds. */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string) ?? 'http://localhost:4000/v1';
export const ORIGIN = API_URL.replace(/\/v1$/, '');

let token: string | null = null;
const KEY = 'ub_token';

// The phone keeps the login in the secure keychain; the web preview uses localStorage.
const web = Platform.OS === 'web';
export async function loadToken() {
  token = web ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  return token;
}
export async function setToken(t: string | null) {
  token = t;
  if (web) return t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY);
  if (t) await SecureStore.setItemAsync(KEY, t);
  else await SecureStore.deleteItemAsync(KEY);
}
export const isLoggedIn = () => !!token;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** A picked photo or file, sent as a multipart field. */
export type Upload = { uri: string; name: string; type: string };

export async function api<T>(path: string, init: { method?: string; body?: unknown; form?: Record<string, string | Upload | undefined> } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (init.form) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(init.form)) {
      if (v == null || v === '') continue;
      // React Native's FormData takes { uri, name, type } for files.
      fd.append(k, v as unknown as Blob);
    }
    body = fd;
  } else if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.body);
  }
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong');
  return data as T;
}

/** Download a PDF or document with the login token, then open the share sheet (save, WhatsApp, print). */
export async function openFile(path: string, filename: string) {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const dest = new File(Paths.cache, filename.replace(/[^\w.-]+/g, '_'));
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(`${API_URL}${path}`, dest, { headers });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: filename.endsWith('.pdf') ? 'application/pdf' : undefined, dialogTitle: filename });
  return file.uri;
}

/** POST a body and save the PDF that comes back (the Umrah Calculator quote), then share it. */
export async function postFile(path: string, body: unknown, filename: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error ?? 'Could not make the file');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(new Uint8Array(await res.arrayBuffer()));
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: filename });
}

/** Full address of an image the API serves (hotel photos, banners). */
export const mediaUrl = (u?: string) => (!u ? undefined : /^https?:/.test(u) ? u : ORIGIN + u);
