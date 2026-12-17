import { useState } from 'react';
import { router } from 'expo-router';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Chips, ErrorText, Field, P, Screen } from '@/components/ui';

/** Customers log in with a code by SMS or WhatsApp; agents with mobile and password. */
export default function Login() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(undefined); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const done = async (token: string) => { await signIn(token); router.back(); };
  return (
    <Screen>
      <Chips value={mode} options={[['otp', 'Code by SMS'], ['password', 'Agent password']]} onChange={(m) => { setMode(m); setSent(false); }} />
      <Card>
        <Field label="Mobile number" value={mobile} onChangeText={setMobile} placeholder="03xx xxxxxxx" keyboardType="phone-pad" autoComplete="tel" />
        {mode === 'password' ? (
          <>
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
            <Button title="Log in" busy={busy} disabled={!mobile || !password} onPress={() => run(async () => done((await api<{ token: string }>('/auth/login', { body: { login: mobile, password } })).token))} />
          </>
        ) : !sent ? (
          <Button title="Send code" busy={busy} disabled={mobile.replace(/\D/g, '').length < 10} onPress={() => run(async () => { const r = await api<{ devCode?: string }>('/auth/otp/request', { body: { mobile } }); setSent(true); if (r.devCode) setCode(r.devCode); })} />
        ) : (
          <>
            <Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" />
            <Field label="Your name (new accounts)" value={name} onChangeText={setName} autoComplete="name" />
            <Button title="Verify and log in" busy={busy} disabled={code.length !== 6} onPress={() => run(async () => done((await api<{ token: string }>('/auth/otp/verify', { body: { mobile, code, name: name || undefined } })).token))} />
          </>
        )}
        <ErrorText text={err} />
      </Card>
      <P small muted>B2B agents get their password after our team approves the agency.</P>
    </Screen>
  );
}
