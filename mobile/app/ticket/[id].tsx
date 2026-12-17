import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { api, isLoggedIn } from '@/lib/api';
import { airportTime, pkr } from '@/lib/format';
import type { Counts, Ticket } from '@/lib/types';
import { Button, C, Card, ErrorText, H1, H2, Loading, P, Row, Screen, TravellerCounts } from '@/components/ui';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<Ticket>();
  const [c, setC] = useState<Counts>({ adults: 1, childrenWithBed: 0, childrenNoBed: 0, infants: 0 });
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ ticket: Ticket }>(`/tickets/${id}`).then((r) => setT(r.ticket)).catch((e) => setErr(e.message)); }, [id]);
  if (!t) return err ? <Screen><ErrorText text={err} /></Screen> : <Loading />;
  const total = c.adults * t.fares.adult + (c.childrenWithBed + c.childrenNoBed) * t.fares.child + c.infants * t.fares.infant;
  const book = async () => {
    if (!isLoggedIn()) return router.push('/login');
    setBusy(true);
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { body: { type: 'ticket', ticketId: t._id, travellers: c } });
      router.replace(`/booking/${r.booking._id}`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: t.sector }} />
      <H1>{t.sector} · {t.airline.name}</H1>
      <P muted>{t.durationDays} days · {t.seatsLeft} seats left{t.baggage ? ` · Baggage ${t.baggage}` : ''}</P>
      <Card>
        <H2>Flights</H2>
        {t.legs.map((l) => <P key={l.flightNo + l.direction} small>{l.direction === 'out' ? 'Going' : 'Return'} · {l.flightNo} · {l.from} {airportTime(l.departAt, l.from)} → {l.to} {airportTime(l.arriveAt, l.to)}</P>)}
        <P small muted>Times are local at each airport.</P>
      </Card>
      <Card>
        <H2>Fares</H2>
        <Row><P>Adult</P><P>{pkr(t.fares.adult)}</P></Row>
        <Row><P>Child</P><P>{pkr(t.fares.child)}</P></Row>
        <Row><P>Infant</P><P>{pkr(t.fares.infant)}</P></Row>
      </Card>
      <Card>
        <H2>Book this ticket</H2>
        <TravellerCounts value={c} onChange={setC} />
        <ErrorText text={err} />
        <Row><P>Total</P><Text style={{ fontSize: 22, fontWeight: '800', color: C.navy }}>{pkr(total)}</Text></Row>
        <Button title={isLoggedIn() ? 'Book now' : 'Log in to book'} onPress={book} busy={busy} />
        <P small muted>Seats are held for at least 2 hours. Upload your payment receipt before the hold ends.</P>
      </Card>
    </Screen>
  );
}
