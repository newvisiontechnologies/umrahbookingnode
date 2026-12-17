import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api, openFile, type Upload } from '@/lib/api';
import { cityName, date, pkr } from '@/lib/format';
import { pickFile } from '@/lib/pick';
import { STATUS, VISA } from '@/lib/status';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, Loading, P, Row, Screen } from '@/components/ui';

type Traveller = { _id?: string; name: string; type: string; passportNo?: string; passportExpiry?: string; visaStatus?: string; photo?: string };
type Booking = {
  _id: string; ref: string; type: string; status: string; totalPkr: number; paidPkr: number; balancePkr: number; minAdvancePkr: number; dueDate?: string; holdUntil?: string;
  travellers: Traveller[]; counts?: Record<string, number>; documents?: { _id: string; kind: string; name: string }[];
  items: { kind: string; label?: string; city?: string; nights?: number; checkIn?: string; checkOut?: string }[];
};
type Detail = { booking: Booking; payments: { _id: string; amountPkr: number; status: string; createdAt: string; rejectReason?: string }[]; bankAccounts: { _id: string; bankName: string; accountTitle: string; accountNo: string; iban?: string }[]; voucher?: { no: string } | null; invoice?: { no: string } | null };

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [d, setD] = useState<Detail>();
  const [msg, setMsg] = useState<string>();
  const [err, setErr] = useState<string>();
  const load = useCallback(() => api<Detail>(`/me/bookings/${id}`).then(setD).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return err ? <Screen><ErrorText text={err} /></Screen> : <Loading />;
  const b = d.booking;
  const s = STATUS[b.status];
  const open = (path: string, name: string) => { setErr(undefined); openFile(path, name).catch((e) => setErr(e.message)); };
  const closed = ['rejected', 'cancelled', 'expired', 'completed'].includes(b.status);
  return (
    <Screen>
      <Stack.Screen options={{ title: b.ref }} />
      <Row><H1>{b.ref}</H1><Badge text={s?.label ?? b.status} tone={s?.tone} /></Row>
      <Card>
        {b.items.filter((i) => i.kind === 'hotel' || i.kind === 'ticket').map((i, k) => (
          <P key={k} small>{i.kind === 'hotel' ? `${cityName(i.city)} · ${i.nights} nights · ${date(i.checkIn)} – ${date(i.checkOut)} · ` : 'Flight · '}<Text style={{ fontWeight: '700' }}>{i.label}</Text></P>
        ))}
      </Card>
      <Card>
        <H2>Downloads</H2>
        {d.voucher && <Button title={`Voucher ${d.voucher.no}`} onPress={() => open(`/me/bookings/${b._id}/voucher.pdf`, `voucher-${b.ref}.pdf`)} />}
        {d.invoice && <Button kind="outline" title="Invoice" onPress={() => open(`/me/bookings/${b._id}/invoice.pdf`, `invoice-${b.ref}.pdf`)} />}
        {(b.documents ?? []).map((x) => <Button key={x._id} kind="outline" title={x.kind === 'visa' ? 'Visa' : x.kind === 'ticket' ? 'E-ticket' : x.name} onPress={() => open(`/me/bookings/${b._id}/documents/${x._id}`, x.name)} />)}
        {d.payments.filter((p) => p.status === 'verified').map((p) => <Button key={p._id} kind="outline" title={`Receipt ${pkr(p.amountPkr)}`} onPress={() => open(`/me/bookings/${b._id}/payments/${p._id}/receipt.pdf`, `receipt-${p._id}.pdf`)} />)}
        {!d.voucher && !d.invoice && !b.documents?.length && <P small muted>Your invoice appears when our team accepts the booking; visa, ticket and voucher follow.</P>}
      </Card>
      <Travellers booking={b} closed={closed} onSaved={load} />
      <Pay d={d} closed={closed} onPaid={() => { setMsg('Receipt uploaded. Our team will verify it.'); load(); }} />
      {msg && <P style={{ color: C.brand }}>{msg}</P>}
      <ErrorText text={err} />
    </Screen>
  );
}

function Travellers({ booking: b, closed, onSaved }: { booking: Booking; closed: boolean; onSaved: () => void }) {
  const c = b.counts ?? {};
  const want: string[] = [...Array(c.adults ?? 0).fill('adult'), ...Array((c.childrenWithBed ?? 0) + (c.childrenNoBed ?? 0)).fill('child'), ...Array(c.infants ?? 0).fill('infant')];
  const [editing, setEditing] = useState(false);
  const [list, setList] = useState<Traveller[]>(want.map((type, i) => b.travellers[i] ?? { name: '', type }));
  const [err, setErr] = useState<string>();
  const set = (i: number, k: keyof Traveller, v: string) => setList(list.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const save = async () => {
    try {
      await api(`/me/bookings/${b._id}/travellers`, { method: 'PUT', body: { travellers: list.filter((t) => t.name.trim()).map((t) => ({ name: t.name.trim(), type: t.type, passportNo: t.passportNo || undefined, passportExpiry: t.passportExpiry?.slice(0, 10) || undefined })) } });
      setEditing(false); onSaved();
    } catch (e) { setErr((e as Error).message); }
  };
  const photo = async (t: Traveller) => {
    const f = await pickFile({ title: `Passport photo for ${t.name}` });
    if (!f || !t._id) return;
    try { await api(`/me/bookings/${b._id}/travellers/${t._id}/photo`, { form: { photo: f } }); onSaved(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Card>
      <Row><H2>Travellers ({b.travellers.length} of {want.length})</H2>{!closed && <Button small kind="outline" title={editing ? 'Close' : 'Edit'} onPress={() => setEditing(!editing)} />}</Row>
      {editing ? (
        <>
          {list.map((t, i) => (
            <View key={i} style={{ gap: 6, borderTopWidth: i ? 1 : 0, borderColor: '#EEF0F3', paddingTop: i ? 8 : 0 }}>
              <Field label={`Name as in passport (${t.type})`} value={t.name} onChangeText={(v) => set(i, 'name', v)} />
              <Row>
                <View style={{ flex: 1 }}><Field label="Passport no." value={t.passportNo ?? ''} onChangeText={(v) => set(i, 'passportNo', v.toUpperCase())} autoCapitalize="characters" /></View>
                <View style={{ flex: 1 }}><Field label="Expiry (YYYY-MM-DD)" value={t.passportExpiry?.slice(0, 10) ?? ''} onChangeText={(v) => set(i, 'passportExpiry', v)} keyboardType="numbers-and-punctuation" /></View>
              </Row>
            </View>
          ))}
          <Button title="Save travellers" onPress={save} />
        </>
      ) : (
        b.travellers.map((t) => (
          <View key={t._id ?? t.name} style={{ borderTopWidth: 1, borderColor: '#EEF0F3', paddingTop: 6, gap: 2 }}>
            <Row><Text style={{ fontWeight: '600' }}>{t.name} <Text style={{ color: C.muted }}>({t.type})</Text></Text>{!closed && t._id && <Button small kind="outline" title={t.photo ? 'Photo ✓' : 'Add photo'} onPress={() => photo(t)} />}</Row>
            <P small muted>{t.passportNo ?? 'Passport to add'} · Visa: {VISA[t.visaStatus ?? ''] ?? t.visaStatus}</P>
          </View>
        ))
      )}
      {!editing && !b.travellers.length && <P small muted>Add each person&apos;s name and passport so we can apply for the visa.</P>}
      <ErrorText text={err} />
    </Card>
  );
}

function Pay({ d, closed, onPaid }: { d: Detail; closed: boolean; onPaid: () => void }) {
  const b = d.booking;
  const need = Math.max(b.minAdvancePkr - b.paidPkr, 0) || b.balancePkr;
  const [amount, setAmount] = useState(String(need));
  const [file, setFile] = useState<Upload>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const upload = async () => {
    if (!file) return;
    setBusy(true); setErr(undefined);
    try { await api(`/me/bookings/${b._id}/payments`, { form: { amountPkr: amount, receipt: file } }); setFile(undefined); onPaid(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <H2>Payment</H2>
      <Row><P small muted>Total</P><P>{pkr(b.totalPkr)}</P></Row>
      <Row><P small muted>Paid</P><P>{pkr(b.paidPkr)}</P></Row>
      <Row><P small muted>Balance</P><Text style={{ fontWeight: '800', color: C.navy }}>{pkr(b.balancePkr)}</Text></Row>
      {b.dueDate && b.balancePkr > 0 && <P small muted>Balance due by {date(b.dueDate)}</P>}
      {b.holdUntil && b.status === 'pending' && <P small style={{ color: C.amber }}>Seats held until {new Date(b.holdUntil).toLocaleString('en-GB')}. Upload your receipt before then.</P>}
      {!closed && b.balancePkr > 0 && (
        <>
          <P small>Pay {b.paidPkr < b.minAdvancePkr ? `at least ${pkr(b.minAdvancePkr - b.paidPkr)} to confirm` : 'the balance'} by bank transfer:</P>
          {d.bankAccounts.map((k) => <P key={k._id} small><Text style={{ fontWeight: '700' }}>{k.bankName}</Text> · {k.accountTitle} · {k.accountNo}{k.iban ? ` · ${k.iban}` : ''}</P>)}
          <Field label="Amount paid (PKR)" value={amount} onChangeText={(t) => setAmount(t.replace(/\D/g, ''))} keyboardType="number-pad" />
          <Button kind="outline" title={file ? `Receipt: ${file.name}` : 'Add receipt photo or PDF'} onPress={async () => setFile((await pickFile({ pdf: true, title: 'Bank receipt' })) ?? file)} />
          <Button title="Upload receipt" onPress={upload} disabled={!file || !amount} busy={busy} />
        </>
      )}
      {d.payments.map((p) => (
        <Row key={p._id} style={{ borderTopWidth: 1, borderColor: '#EEF0F3', paddingTop: 6 }}>
          <P small>{date(p.createdAt)} · {pkr(p.amountPkr)}</P>
          <P small style={{ color: p.status === 'verified' ? C.brand : p.status === 'rejected' ? C.red : C.amber }}>{p.status === 'uploaded' ? 'Being checked' : p.status}{p.rejectReason ? ` · ${p.rejectReason}` : ''}</P>
        </Row>
      ))}
      <ErrorText text={err} />
    </Card>
  );
}
