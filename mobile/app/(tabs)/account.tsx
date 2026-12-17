import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, openFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date } from '@/lib/format';
import { Button, C, Card, ErrorText, Field, H1, H2, P, Row, Screen } from '@/components/ui';

type Voucher = { _id: string; no: string; booking: { _id: string; ref: string; departDate?: string; package?: { title: string } } };
type Hajj = { _id: string; fullName: string; status: string; createdAt: string; ackCode?: string };
const HAJJ: Record<string, string> = { new: 'Received', contacted: 'We contacted you', documents_received: 'Documents received', confirmed: 'Confirmed', cancelled: 'Cancelled' };

export default function Account() {
  const { me, signOut, refresh } = useAuth();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [hajj, setHajj] = useState<Hajj[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [err, setErr] = useState<string>();
  useFocusEffect(useCallback(() => {
    if (!me) return;
    setName(me.name); setEmail(me.email ?? '');
    api<{ vouchers: Voucher[] }>('/me/vouchers').then((r) => setVouchers(r.vouchers)).catch(() => {});
    api<{ registrations: Hajj[] }>('/me/hajj').then((r) => setHajj(r.registrations)).catch(() => {});
  }, [me]));
  const run = (fn: () => Promise<unknown>, ok: string) => { setErr(undefined); setMsg(undefined); fn().then(() => { setMsg(ok); refresh(); }).catch((e) => setErr(e.message)); };

  if (!me) return (
    <Screen>
      <Card><H2>Welcome</H2><P muted>Log in to book, pay and download your voucher.</P><Button title="Log in" onPress={() => router.push('/login')} /></Card>
      <Card><H2>More</H2><Button kind="outline" title="Hajj 2028 registration" onPress={() => router.push('/hajj')} /><Button kind="outline" title="Register as a B2B agent" onPress={() => router.push('/b2b')} /></Card>
    </Screen>
  );
  return (
    <Screen>
      <H1>{me.name}</H1>
      <P muted>{me.mobile}{me.type === 'agent' ? ' · B2B agent' : ''}</P>
      {me.type === 'agent' && <Card><H2>Agent</H2><P small muted>Agent prices are shown across the app. Book for your customers and track what you have paid.</P><Button title="My ledger" onPress={() => router.push('/ledger')} /></Card>}
      <Card>
        <H2>Final bookings (vouchers)</H2>
        {vouchers.map((v) => (
          <Row key={v._id}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.navy }}>{v.no}</Text><P small muted>{v.booking?.package?.title ?? v.booking?.ref} · {date(v.booking?.departDate)}</P></View>
            <Button small title="Download" onPress={() => openFile(`/me/bookings/${v.booking._id}/voucher.pdf`, `voucher-${v.no}.pdf`).catch((e) => setErr(e.message))} />
          </Row>
        ))}
        {!vouchers.length && <P small muted>Your voucher appears here once your booking is confirmed and our team issues it.</P>}
      </Card>
      <Card>
        <H2>Hajj 2028</H2>
        {hajj.map((h) => (
          <Row key={h._id}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '600' }}>{h.fullName}</Text><P small muted>Sent {date(h.createdAt)} · {HAJJ[h.status] ?? h.status}</P></View>
            {h.ackCode && <Button small kind="outline" title="Slip" onPress={() => openFile(`/hajj/ack/${h.ackCode}.pdf`, `hajj-${h.ackCode}.pdf`).catch((e) => setErr(e.message))} />}
          </Row>
        ))}
        <Button kind="outline" title="Register for Hajj 2028" onPress={() => router.push('/hajj')} />
      </Card>
      <Card>
        <H2>Profile</H2>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <Button title="Save" onPress={() => run(() => api('/me/profile', { method: 'PATCH', body: { name, ...(email && { email }) } }), 'Profile saved')} />
      </Card>
      <Card>
        <H2>Change mobile number</H2>
        <Field label="New mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
        {!sent ? <Button kind="outline" title="Send code" disabled={mobile.replace(/\D/g, '').length < 10} onPress={() => run(async () => { await api('/auth/otp/request', { body: { mobile } }); setSent(true); }, 'Code sent to the new number')} /> : (
          <><Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} /><Button title="Confirm" onPress={() => run(() => api('/me/mobile', { body: { mobile, code } }), 'Mobile number changed')} /></>
        )}
      </Card>
      {msg && <P style={{ color: C.brand }}>{msg}</P>}
      <ErrorText text={err} />
      <Button kind="outline" title="Log out" onPress={signOut} />
    </Screen>
  );
}
