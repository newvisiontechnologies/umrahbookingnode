import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, loadToken, setToken } from './api';
import { registerPush, unregisterPush } from './push';
import type { Me } from './types';

type Auth = { me?: Me | null; ready: boolean; signIn: (token: string) => Promise<void>; signOut: () => Promise<void>; refresh: () => Promise<void> };
const Ctx = createContext<Auth>({ ready: false, signIn: async () => {}, signOut: async () => {}, refresh: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>();
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    try { setMe((await api<{ user: Me }>('/auth/me')).user); } catch { await setToken(null); setMe(null); }
  }, []);
  useEffect(() => {
    loadToken().then(async (t) => { if (t) { await refresh(); registerPush().catch(() => {}); } else setMe(null); setReady(true); });
  }, [refresh]);
  const signIn = async (t: string) => { await setToken(t); await refresh(); registerPush().catch(() => {}); };
  const signOut = async () => { await unregisterPush().catch(() => {}); await setToken(null); setMe(null); };
  // Screens wait until the saved login is read, so a booking opened from a notification loads with the token.
  return <Ctx.Provider value={{ me, ready, signIn, signOut, refresh }}>{ready ? children : null}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
