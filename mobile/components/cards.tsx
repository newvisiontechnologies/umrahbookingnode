import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { mediaUrl } from '@/lib/api';
import { airportTime, cityName, date, distance, pkr } from '@/lib/format';
import type { Hotel, Package, RateCard, Ticket } from '@/lib/types';
import { C, Card, P, Row } from './ui';

export function PackageCard({ p }: { p: Package }) {
  const img = p.images?.[0]?.url ?? p.stays[0]?.hotel?.photos?.[0]?.url;
  return (
    <Pressable onPress={() => router.push(`/package/${p.slug}`)} accessibilityRole="link">
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {img && <Image source={{ uri: mediaUrl(img) }} style={{ height: 150 }} contentFit="cover" accessibilityIgnoresInvertColors />}
        <View style={{ padding: 14, gap: 4 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: C.navy }}>{p.title}</Text>
          <P muted small>{[p.durationDays && `${p.durationDays} days`, p.departureCity, date(p.departDate)].filter(Boolean).join(' · ')}</P>
          <P small>{p.stays.map((s) => `${cityName(s.city)} ${s.nights}N`).join(' · ')}</P>
          <Row><P muted small>From, per person</P><Text style={{ fontWeight: '800', color: C.brand, fontSize: 16 }}>{pkr(p.prices?.fromPkr)}</Text></Row>
        </View>
      </Card>
    </Pressable>
  );
}

export function HotelCard({ h }: { h: Hotel }) {
  const img = h.photos?.[0]?.url;
  return (
    <Pressable onPress={() => router.push(`/hotel/${h.city}/${h.slug}`)} accessibilityRole="link">
      <Card style={{ flexDirection: 'row', padding: 0, overflow: 'hidden', gap: 0 }}>
        {img ? <Image source={{ uri: mediaUrl(img) }} style={{ width: 110, minHeight: 110 }} contentFit="cover" /> : <View style={{ width: 110, backgroundColor: C.mist }} />}
        <View style={{ padding: 12, flex: 1, gap: 3 }}>
          <Text style={{ fontWeight: '700', color: C.navy }}>{h.name}</Text>
          <P muted small>{cityName(h.city)} · {h.stars ? `${h.stars}-star` : 'Economy'}</P>
          <P small>{distance(h.distanceM, h.shuttle)}</P>
          {h.fromPkr != null && <P small>From <Text style={{ fontWeight: '800', color: C.brand }}>{pkr(h.fromPkr)}</Text> per night</P>}
        </View>
      </Card>
    </Pressable>
  );
}

export function TicketCard({ t }: { t: Ticket }) {
  const out = t.legs.find((l) => l.direction === 'out') ?? t.legs[0];
  return (
    <Pressable onPress={() => router.push(`/ticket/${t._id}`)} accessibilityRole="link">
      <Card>
        <Row><Text style={{ fontWeight: '700', color: C.navy }}>{t.sector} · {t.airline.name}</Text><Text style={{ fontWeight: '800', color: C.brand }}>{pkr(t.fares.adult)}</Text></Row>
        {out && <P small>{out.flightNo} · {out.from} {airportTime(out.departAt, out.from)} → {out.to}</P>}
        <P muted small>{t.durationDays} days · {t.seatsLeft} seats left{t.baggage ? ` · ${t.baggage}` : ''}</P>
      </Card>
    </Pressable>
  );
}

export function RateCards({ cards }: { cards?: RateCard[] }) {
  if (!cards?.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {cards.map((c) => (
        <View key={c.key} style={{ width: '48%', backgroundColor: C.mist, borderRadius: 12, padding: 10 }}>
          <P muted small>{c.label}</P>
          <Text style={{ fontWeight: '800', color: C.navy, fontSize: 16 }}>{pkr(c.pricePkr)}</Text>
          <P muted small>per person</P>
        </View>
      ))}
    </View>
  );
}
