'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, setToken } from '@/lib/api';

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next') ?? '/account';
  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(undefined); try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  const request = () => run(async () => {
    const r = await api<{ devCode?: string }>('/auth/otp/request', { method: 'POST', body: JSON.stringify({ mobile }) });
    setSent(true);
    setMsg(r.devCode ? `Test code: ${r.devCode}` : 'We sent a 6-digit code by SMS and WhatsApp.');
  });
  const verify = () => run(async () => {
    const r = await api<{ token: string }>('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ mobile, code, name: name || undefined }) });
    setToken(r.token); router.push(next);
  });
  const login = () => run(async () => {
    const r = await api<{ token: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ login: mobile, password }) });
    setToken(r.token); router.push(next);
  });

  return (
    <div className="card mx-auto mt-10 max-w-md p-6">
      <h1 className="text-2xl font-bold">Login</h1>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className={`chip ${mode === 'otp' ? 'chip-on' : ''}`} onClick={() => setMode('otp')}>Customer</button>
        <button className={`chip ${mode === 'password' ? 'chip-on' : ''}`} onClick={() => setMode('password')}>Agent / Partner</button>
      </div>
      <label className="mt-4 block"><span className="label">Mobile number</span><input className="input" inputMode="tel" placeholder="03xx xxxxxxx" value={mobile} onChange={(e) => setMobile(e.target.value)} /></label>
      {mode === 'otp' ? (
        !sent ? <button className="btn-primary mt-4 w-full" onClick={request} disabled={busy || mobile.length < 10}>Send code</button> : (
          <>
            <label className="mt-3 block"><span className="label">6-digit code</span><input className="input tracking-widest" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <label className="mt-3 block"><span className="label">Your name (first time only)</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn-primary mt-4 w-full" onClick={verify} disabled={busy || code.length !== 6}>Login</button>
          </>
        )
      ) : (
        <>
          <label className="mt-3 block"><span className="label">Password</span><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="btn-primary mt-4 w-full" onClick={login} disabled={busy}>Login</button>
        </>
      )}
      {msg && <p className="mt-3 text-sm text-ink/70">{msg}</p>}
    </div>
  );
}

export default function Page() {
  return <div className="container-x"><Suspense><LoginForm /></Suspense></div>;
}
