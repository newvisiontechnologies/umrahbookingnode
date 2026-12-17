import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { api, isLoggedIn, mediaUrl } from '@/lib/api';
import { airportTime, cityName, date, distance, pkr } from '@/lib/format';
import { TWO_ADULTS, type Counts, type Package, type Ticket } from '@/lib/types';
import { RateCards } from '@/components/cards';
import { Button, C, Card, Chips, ErrorText, H1, H2, Loading, P, Row, Screen, TravellerCounts } from '@/components/ui';

type Choice = { kind: 'sharing' } | { kind: 'rooms'; rooms: { size: number; count: number }[] };
type Quote = { stays: { hotelName: string; city: string; roomOptions: { label: string; choice: Choice }[] }[]; group?: { totalPkr: number } };

export default function PackageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [p, setP] = useState<Package & { ticket?: Ticket }>();
  const [err, setErr] = useState<string>();
  useEffect(() => { api<{ package: Package & { ticket?: Ticket } }>(`/packages/${slug}`).then((r) => setP(r.package)).catch((e) => setErr(e.message)); }, [slug]);
  if (!p) return err ? <Screen><ErrorText text={err} /></Screen> : <Loading />;
  const img = p.images?.[0]?.url ?? p.stays[0]?.hotel?.photos?.[0]?.url;
  return (
    <Screen>
      <Stack.Screen options={{ title: p.title }} />
      {img && <Image source={{ uri: mediaUrl(img) }} style={{ height: 190, borderRadius: 16 }} contentFit="cover" />}
      <H1>{p.title}</H1>
      <P muted>{[p.durationDays && `${p.durationDays} days`, `from ${p.departureCity}`, date(p.departDate)].filter(Boolean).join(' · ')}</P>
      <Card><H2>Price per person</H2><RateCards cards={p.prices?.rateCards} /></Card>
      <Card>
        <H2>Hotels</H2>
        {p.stays.map((s, i) => (
          <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderColor: '#EEF0F3', paddingTop: i ? 8 : 0 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{cityName(s.city)} · {s.nights} nights</Text>
            <P small>{s.hotel?.name} · {s.hotel?.stars ? `${s.hotel.stars}-star` : 'Economy'} · {distance(s.hotel?.distanceM, s.hotel?.shuttle)}</P>
          </View>
        ))}
      </Card>
      {p.ticket && (
        <Card>
          <H2>Flights · {p.ticket.airline?.name}</H2>
          {p.ticket.legs.map((l) => <P key={l.flightNo + l.direction} small>{l.flightNo} · {l.from} {airportTime(l.departAt, l.from)} → {l.to} {airportTime(l.arriveAt, l.to)}</P>)}
        </Card>
      )}
      {!!p.inclusions?.length && <Card><H2>Included</H2>{p.inclusions.map((x) => <P key={x} small>✓ {x}</P>)}</Card>}
      <BookPackage packageId={p._id} />
    </Screen>
  );
}

function BookPackage({ packageId }: { packageId: string }) {
  const [counts, setCounts] = useState<Counts>(TWO_ADULTS);
  const [quote, setQuote] = useState<Quote>();
  const [picked, setPicked] = useState<number[]>([]);
  const [total, setTotal] = useState<number>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setTotal(undefined);
    api<Quote>(`/packages/by-id/${packageId}/quote`, { body: { travellers: counts } }).then((q) => { setQuote(q); setPicked(q.stays.map(() => 0)); setErr(undefined); }).catch((e) => setErr(e.message));
  }, [packageId, counts]);
  useEffect(() => {
    if (!quote || picked.length !== quote.stays.length) return;
    const choices = quote.stays.map((s, i) => s.roomOptions[picked[i]!]?.choice);
    if (choices.some((c) => !c)) return;
    api<Quote>(`/packages/by-id/${packageId}/quote`, { body: { travellers: counts, choices } }).then((q) => setTotal(q.group?.totalPkr)).catch((e) => setErr(e.message));
  }, [quote, picked, packageId, counts]);
  const book = async () => {
    if (!isLoggedIn()) return router.push('/login');
    setBusy(true);
    try {
      const choice = quote!.stays.map((s, i) => s.roomOptions[picked[i]!]!.choice);
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { body: { type: 'package', packageId, travellers: counts, choice } });
      router.replace(`/booking/${r.booking._id}`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <H2>Book this package</H2>
      <TravellerCounts value={counts} onChange={setCounts} />
      {quote?.stays.map((s, i) => (
        <View key={i} style={{ gap: 6 }}>
          <P small muted>{s.hotelName} ({cityName(s.city)}): room option</P>
          <Chips value={String(picked[i])} options={s.roomOptions.map((o, j) => [String(j), o.label] as [string, string])} onChange={(v) => setPicked(picked.map((x, k) => (k === i ? Number(v) : x)))} />
        </View>
      ))}
      <ErrorText text={err} />
      <Row><P>Group total</P><Text style={{ fontSize: 22, fontWeight: '800', color: C.navy }}>{pkr(total)}</Text></Row>
      <Button title={isLoggedIn() ? 'Book now' : 'Log in to book'} onPress={book} busy={busy} disabled={total == null} />
      <P small muted>Pay at least 30% advance by bank transfer after our team accepts your booking.</P>
    </Card>
  );
}
