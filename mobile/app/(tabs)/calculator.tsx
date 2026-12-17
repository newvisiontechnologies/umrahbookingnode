import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { api, isLoggedIn, postFile } from '@/lib/api';
import { cityName, date, pkr } from '@/lib/format';
import { TWO_ADULTS, type Counts, type RateCard, type Ticket } from '@/lib/types';
import { RateCards } from '@/components/cards';
import { Button, C, Card, Chips, ErrorText, Field, H2, P, Row, Screen, TravellerCounts } from '@/components/ui';

type HotelOpt = { _id: string; name: string; city: 'makkah' | 'madinah' };
type Stay = { city: 'makkah' | 'madinah'; hotelId: string; nights: number };
type Quote = {
  travelDates: { from: string; to: string }; remainingNights: number; warnings: string[]; visaType: string;
  stays: { hotelName: string; city: string; checkIn: string; checkOut: string; nights: number; roomOptions: { label: string; choice: unknown }[] }[];
  rateCards: RateCard[]; transport: { type: string; vehicle?: { name: string } }; group?: { totalPkr: number };
};

/** Umrah Calculator: flight, persons, hotel stays, transport and extras; price per person for each room type. */
export default function Calculator() {
  const [opts, setOpts] = useState<{ hotels: HotelOpt[]; vehicles: { _id: string; name: string; seats: number }[]; extras: { _id: string; name: string }[] }>();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketId, setTicketId] = useState('');
  const [startDate, setStart] = useState('');
  const [counts, setCounts] = useState<Counts>(TWO_ADULTS);
  const [stays, setStays] = useState<Stay[]>([{ city: 'makkah', hotelId: '', nights: 4 }]);
  const [transport, setTransport] = useState<'bus' | 'private'>('bus');
  const [vehicleId, setVehicle] = useState('');
  const [extraIds, setExtras] = useState<string[]>([]);
  const [quote, setQuote] = useState<Quote>();
  const [picked, setPicked] = useState<number[]>([]);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<NonNullable<typeof opts>>('/calculator/options').then(setOpts).catch(() => {});
    api<{ tickets: Ticket[] }>('/tickets').then((r) => setTickets(r.tickets)).catch(() => {});
  }, []);

  const request = useMemo(() => ({
    ticketId: ticketId || undefined, startDate: ticketId ? undefined : startDate || undefined, travellers: counts,
    stays: stays.map((s, i) => ({ ...s, choice: quote?.stays[i]?.roomOptions[picked[i] ?? -1]?.choice })),
    transport: transport === 'private' ? { type: 'private', vehicleId } : { type: 'bus' }, extraIds,
  }), [ticketId, startDate, counts, stays, transport, vehicleId, extraIds, quote, picked]);

  const calculate = async (withChoices: boolean, next = picked) => {
    setErr(undefined); setBusy(true);
    try {
      const body = withChoices ? { ...request, stays: stays.map((s, i) => ({ ...s, choice: quote?.stays[i]?.roomOptions[next[i] ?? -1]?.choice })) } : { ...request, stays };
      const q = await api<Quote>('/calculator/quote', { body });
      setQuote(q);
      if (!withChoices) setPicked(q.stays.map(() => 0));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const pick = (i: number, j: number) => { const next = picked.map((p, k) => (k === i ? j : p)); setPicked(next); calculate(true, next); };
  const set = (i: number, patch: Partial<Stay>) => { setStays(stays.map((s, k) => (k === i ? { ...s, ...patch } : s))); setQuote(undefined); };
  const book = async () => {
    if (!isLoggedIn()) return router.push('/login');
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { body: { type: 'custom', ...request } });
      router.push(`/booking/${r.booking._id}`);
    } catch (e) { setErr((e as Error).message); }
  };
  const whatsapp = () => {
    if (!quote) return;
    const text = `Umrah Package Quote ${date(quote.travelDates.from)} – ${date(quote.travelDates.to)}\n` + quote.stays.map((s) => `${cityName(s.city)} ${s.nights}N: ${s.hotelName}`).join('\n') + '\n' + quote.rateCards.map((c) => `${c.label}: ${pkr(c.pricePkr)}`).join('\n');
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
  };

  return (
    <Screen>
      <Card>
        <H2>1. Flight</H2>
        <Chips value={ticketId} options={[['', 'No ticket'], ...tickets.map((t) => [t._id, `${t.sector} · ${date(t.departAt)} · ${t.durationDays}d`] as [string, string])]} onChange={(v) => { setTicketId(v); setQuote(undefined); }} />
        {!ticketId && <Field label="Arrival in Saudi Arabia (YYYY-MM-DD)" value={startDate} onChangeText={setStart} placeholder="2027-02-05" keyboardType="numbers-and-punctuation" />}
      </Card>
      <Card><H2>2. Persons</H2><TravellerCounts value={counts} onChange={(c) => { setCounts(c); setQuote(undefined); }} /></Card>
      <Card>
        <Row><H2>3. Hotel stays</H2>{quote && ticketId ? <P small>Remaining nights: <Text style={{ fontWeight: '800' }}>{quote.remainingNights}</Text></P> : null}</Row>
        {stays.map((s, i) => (
          <View key={i} style={{ gap: 6, borderTopWidth: i ? 1 : 0, borderColor: '#EEF0F3', paddingTop: i ? 10 : 0 }}>
            <Row>
              <Chips value={s.city} options={[['makkah', 'Makkah'], ['madinah', 'Madinah']]} onChange={(c) => set(i, { city: c, hotelId: '' })} />
              {stays.length > 1 && <Pressable onPress={() => setStays(stays.filter((_, k) => k !== i))} accessibilityLabel="Remove stay"><Text style={{ color: C.muted, fontSize: 18 }}>✕</Text></Pressable>}
            </Row>
            <Chips value={s.hotelId} options={(opts?.hotels ?? []).filter((h) => h.city === s.city).map((h) => [h._id, h.name] as [string, string])} onChange={(h) => set(i, { hotelId: h })} />
            <Field label="Nights" value={String(s.nights || '')} onChangeText={(t) => set(i, { nights: Number(t.replace(/\D/g, '')) })} keyboardType="number-pad" />
          </View>
        ))}
        <Button kind="outline" small title="+ Add hotel stay" onPress={() => setStays([...stays, { city: stays.at(-1)?.city === 'makkah' ? 'madinah' : 'makkah', hotelId: '', nights: 4 }])} />
      </Card>
      <Card>
        <H2>4. Transport and extras</H2>
        <Chips value={transport} options={[['bus', 'Visa with bus'], ['private', 'Private transport']]} onChange={(t) => { setTransport(t); setQuote(undefined); }} />
        {transport === 'private' && <Chips value={vehicleId} options={(opts?.vehicles ?? []).map((v) => [v._id, `${v.name} (${v.seats})`] as [string, string])} onChange={setVehicle} />}
        {!!opts?.extras.length && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {opts.extras.map((x) => {
              const on = extraIds.includes(x._id);
              return <Pressable key={x._id} onPress={() => setExtras(on ? extraIds.filter((i) => i !== x._id) : [...extraIds, x._id])} style={{ borderWidth: 1, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brand : C.white, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}><Text style={{ color: on ? C.white : C.navy, fontWeight: '600', fontSize: 13 }}>{x.name}</Text></Pressable>;
            })}
          </View>
        )}
      </Card>
      <Button title="Calculate" onPress={() => calculate(false)} busy={busy} disabled={stays.some((s) => !s.hotelId || !s.nights) || (!ticketId && !/^\d{4}-\d{2}-\d{2}$/.test(startDate))} />
      <ErrorText text={err} />
      {quote && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ backgroundColor: C.navy, padding: 14 }}><Text style={{ color: C.white, fontWeight: '800', fontSize: 17 }}>Umrah Package Quote</Text><Text style={{ color: '#ffffffcc' }}>{date(quote.travelDates.from)} – {date(quote.travelDates.to)}</Text></View>
          <View style={{ padding: 14, gap: 10 }}>
            {quote.warnings.map((w) => <P key={w} small style={{ color: C.amber }}>{w}</P>)}
            {quote.stays.map((s, i) => (
              <View key={i} style={{ gap: 6, borderWidth: 1, borderColor: '#EEF0F3', borderRadius: 12, padding: 10 }}>
                <Text style={{ color: C.brand, fontWeight: '700', fontSize: 12 }}>{cityName(s.city).toUpperCase()} · {s.nights} NIGHTS · {date(s.checkIn)} – {date(s.checkOut)}</Text>
                <Text style={{ fontWeight: '700' }}>{s.hotelName}</Text>
                <Chips value={String(picked[i])} options={s.roomOptions.map((o, j) => [String(j), o.label] as [string, string])} onChange={(v) => pick(i, Number(v))} />
              </View>
            ))}
            <RateCards cards={quote.rateCards} />
            <P small muted>Visa {quote.visaType === 'with_bus' ? 'with bus' : 'without bus'}{quote.transport.vehicle ? ` · Private ${quote.transport.vehicle.name}` : ''}</P>
            <Row><P>Group total</P><Text style={{ fontSize: 22, fontWeight: '800', color: C.navy }}>{pkr(quote.group?.totalPkr)}</Text></Row>
            <Button title="Book now" onPress={book} disabled={!quote.group} />
            <Row>
              <View style={{ flex: 1 }}><Button kind="outline" title="Download PDF" onPress={() => postFile('/calculator/quote.pdf', request, 'umrah-package-quote.pdf').catch((e) => setErr(e.message))} /></View>
              <View style={{ flex: 1 }}><Button kind="outline" title="WhatsApp" onPress={whatsapp} /></View>
            </Row>
          </View>
        </Card>
      )}
    </Screen>
  );
}
