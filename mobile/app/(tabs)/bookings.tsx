import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, pkr } from '@/lib/format';
import { STATUS } from '@/lib/status';
import { Badge, Button, C, Card, H2, P, Row } from '@/components/ui';

type B = { _id: string; ref: string; type: string; status: string; totalPkr: number; balancePkr: number; departDate?: string; contact?: { name?: string } };

export default function Bookings() {
  const { me } = useAuth();
  const [list, setList] = useState<B[]>();
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => { if (!me) return; setLoading(true); api<{ bookings: B[] }>('/me/bookings').then((r) => setList(r.bookings)).catch(() => setList([])).finally(() => setLoading(false)); }, [me]);
  useFocusEffect(load);
  if (!me) return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card><H2>Your bookings live here</H2><P muted>Log in with your mobile number to see bookings, upload receipts and download your voucher.</P><Button title="Log in" onPress={() => router.push('/login')} /></Card>
    </ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {list?.map((b) => {
        const s = STATUS[b.status];
        return (
          <Pressable key={b._id} onPress={() => router.push(`/booking/${b._id}`)} accessibilityRole="link">
            <Card>
              <Row><Text style={{ fontWeight: '700', color: C.navy }}>{b.ref} · {b.type === 'custom' ? 'Umrah package' : b.type}</Text><Text style={{ fontWeight: '800' }}>{pkr(b.totalPkr)}</Text></Row>
              <Row><Badge text={s?.label ?? b.status} tone={s?.tone} /><P small muted>Balance {pkr(b.balancePkr)}</P></Row>
              <P small muted>{[b.departDate && `Departs ${date(b.departDate)}`, me.type === 'agent' && b.contact?.name].filter(Boolean).join(' · ')}</P>
            </Card>
          </Pressable>
        );
      })}
      {list && !list.length && <P muted>No bookings yet. Pick a package or use the Calculator.</P>}
    </ScrollView>
  );
}
