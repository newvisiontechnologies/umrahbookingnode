import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { api, isLoggedIn, mediaUrl } from '@/lib/api';
import { cityName, distance, pkr } from '@/lib/format';
import { TWO_ADULTS, type Counts, type Hotel } from '@/lib/types';
import { Button, C, Card, ErrorText, Field, H1, H2, Loading, P, Row, Screen, TravellerCounts } from '@/components/ui';

type Rate = { label: string; persons: number; calculation: string; perPersonPkr: number };
type Option = { label: string; choice: unknown; totalPkr: number; perPersonPkr: number };

export default function HotelScreen() {
  const { city, slug } = useLocalSearchParams<{ city: string; slug: string }>();
  const [d, setD] = useState<{ hotel: Hotel; rates: Rate[] }>();
  const [err, setErr] = useState<string>();
  useEffect(() => { api<{ hotel: Hotel; rates: Rate[] }>(`/hotels/${city}/${slug}`).then(setD).catch((e) => setErr(e.message)); }, [city, slug]);
  if (!d) return err ? <Screen><ErrorText text={err} /></Screen> : <Loading />;
  const h = d.hotel;
  return (
    <Screen>
      <Stack.Screen options={{ title: h.name }} />
      {!!h.photos?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {h.photos.map((ph) => <Image key={ph.url} source={{ uri: mediaUrl(ph.url) }} style={{ width: 280, height: 180, borderRadius: 14 }} contentFit="cover" accessibilityLabel={ph.alt ?? h.name} />)}
        </ScrollView>
      )}
      <H1>{h.name}</H1>
      <P muted>{cityName(h.city)} · {h.stars ? `${h.stars}-star` : 'Economy'} · {distance(h.distanceM, h.shuttle)}</P>
      {!!h.shortDescription && <P>{h.shortDescription}</P>}
      <Card>
        <H2>Tonight&apos;s price per person</H2>
        {d.rates.map((r) => <Row key={r.label}><P>{r.label}</P><Text style={{ fontWeight: '800', color: C.navy }}>{pkr(r.perPersonPkr)}</Text></Row>)}
        {!d.rates.length && <P muted>Rates for these dates are coming soon.</P>}
      </Card>
      {!!h.facilities?.length && <Card><H2>Facilities</H2><P small>{h.facilities.join(' · ')}</P></Card>}
      <BookHotel hotelId={h._id} />
    </Screen>
  );
}

function BookHotel({ hotelId }: { hotelId: string }) {
  const [checkIn, setIn] = useState('');
  const [checkOut, setOut] = useState('');
  const [counts, setCounts] = useState<Counts>(TWO_ADULTS);
  const [options, setOptions] = useState<Option[]>();
  const [missing, setMissing] = useState<string[]>([]);
  const [err, setErr] = useState<string>();
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  const search = async () => {
    setErr(undefined);
    try {
      const q = new URLSearchParams({ checkIn, checkOut, ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, String(v)])) });
      const r = await api<{ options: Option[]; missing: string[] }>(`/hotels/${hotelId}/options?${q}`);
      setOptions(r.options); setMissing(r.missing);
    } catch (e) { setErr((e as Error).message); }
  };
  const book = async (o: Option) => {
    if (!isLoggedIn()) return router.push('/login');
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { body: { type: 'hotel', hotelId, checkIn, checkOut, travellers: counts, choice: o.choice } });
      router.replace(`/booking/${r.booking._id}`);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Card>
      <H2>Book this hotel</H2>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Check-in (YYYY-MM-DD)" value={checkIn} onChangeText={setIn} placeholder="2027-02-05" keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 1 }}><Field label="Check-out" value={checkOut} onChangeText={setOut} placeholder="2027-02-12" keyboardType="numbers-and-punctuation" /></View>
      </View>
      <TravellerCounts value={counts} onChange={setCounts} />
      <Button title="Show room options" onPress={search} disabled={!ok.test(checkIn) || !ok.test(checkOut)} kind="navy" />
      <ErrorText text={err} />
      {missing.length > 0 && <P small style={{ color: C.amber }}>Rates are not available yet for: {missing.join(', ')}</P>}
      {options?.map((o) => (
        <Row key={o.label} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 10 }}>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{o.label}</Text><P small muted>{pkr(o.perPersonPkr)} per person</P></View>
          <Text style={{ fontWeight: '800', color: C.navy }}>{pkr(o.totalPkr)}</Text>
          <Button small title="Book" onPress={() => book(o)} />
        </Row>
      ))}
    </Card>
  );
}
