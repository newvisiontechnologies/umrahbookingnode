import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '@/lib/api';
import { date, pkr } from '@/lib/format';
import { STATUS } from '@/lib/status';
import { C, Card, Loading, P, Row, Screen } from '@/components/ui';

type L = { totalPkr: number; paidPkr: number; balancePkr: number; bookings: { _id: string; ref: string; status: string; totalPkr: number; paidPkr: number; createdAt: string }[] };

export default function Ledger() {
  const [l, setL] = useState<L>();
  useEffect(() => { api<L>('/me/ledger').then(setL).catch(() => {}); }, []);
  if (!l) return <Loading />;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['Total', l.totalPkr], ['Paid', l.paidPkr], ['Balance', l.balancePkr]] as const).map(([k, v]) => (
          <Card key={k} style={{ flex: 1, alignItems: 'center' }}><P small muted>{k}</P><Text style={{ fontWeight: '800', color: C.navy }}>{pkr(v)}</Text></Card>
        ))}
      </View>
      <Card>
        {l.bookings.map((b) => (
          <Row key={b._id} style={{ borderBottomWidth: 1, borderColor: '#EEF0F3', paddingBottom: 6 }}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.navy }} onPress={() => router.push(`/booking/${b._id}`)}>{b.ref}</Text><P small muted>{date(b.createdAt)} · {STATUS[b.status]?.label ?? b.status}</P></View>
            <View style={{ alignItems: 'flex-end' }}><P small>{pkr(b.totalPkr)}</P><P small muted>paid {pkr(b.paidPkr)}</P></View>
          </Row>
        ))}
        {!l.bookings.length && <P muted>No bookings yet.</P>}
      </Card>
      <P small muted>Agents pay in full before each booking is confirmed.</P>
    </Screen>
  );
}
