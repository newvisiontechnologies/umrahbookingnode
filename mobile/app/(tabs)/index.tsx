import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, mediaUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Package, Ticket } from '@/lib/types';
import { PackageCard, TicketCard } from '@/components/cards';
import { C, H2, P } from '@/components/ui';

type Banner = { title?: string; subtitle?: string; image?: string; link?: string };
const LINKS: [string, string, string][] = [['Packages', '/packages', '▦'], ['Hotels', '/hotels', '⌂'], ['Tickets', '/tickets', '✈'], ['Calculator', '/calculator', '＋'], ['Hajj 2028', '/hajj', '☪'], ['B2B agents', '/b2b', '◆']];

export default function Home() {
  const { me } = useAuth();
  const [pk, setPk] = useState<Package[]>([]);
  const [tk, setTk] = useState<Ticket[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  useEffect(() => {
    api<{ packages: Package[] }>('/packages').then((r) => setPk(r.packages)).catch(() => {});
    api<{ tickets: Ticket[] }>('/tickets').then((r) => setTk(r.tickets)).catch(() => {});
    api<{ content?: { banners: Banner[] } }>('/settings').then((r) => setBanners(r.content?.banners ?? [])).catch(() => {});
  }, [me?.type]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.navy }} edges={['top']}>
      <ScrollView style={{ backgroundColor: C.mist }} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ backgroundColor: C.navy, padding: 20, paddingBottom: 28, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={require('../../assets/logo.png')} style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityLabel="Umrahbooking.pk logo" />
            <Text style={{ color: C.white, fontWeight: '800', fontSize: 20 }}>Umrahbooking<Text style={{ color: C.brand }}>.pk</Text></Text>
          </View>
          <Text style={{ color: C.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1, marginTop: 8 }}>PAKISTAN&apos;S 1ST UMRAH PORTAL</Text>
          <Text style={{ color: C.white, fontSize: 24, fontWeight: '800' }}>{me ? `Assalam o Alaikum, ${me.name.split(' ')[0]}` : 'Book your Umrah with prices you can trust'}</Text>
          {me?.type === 'agent' && <Text style={{ color: C.gold }}>Agent prices are shown on every package and ticket.</Text>}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16, marginTop: -16 }}>
          {LINKS.map(([l, href, g]) => (
            <Pressable key={href} onPress={() => router.push(href as never)} accessibilityRole="link" style={{ width: '31%', backgroundColor: C.white, borderRadius: 14, paddingVertical: 14, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#EEF0F3' }}>
              <Text style={{ fontSize: 22, color: C.brand }} accessible={false}>{g}</Text>
              <Text style={{ fontWeight: '700', color: C.navy, fontSize: 13 }}>{l}</Text>
            </Pressable>
          ))}
        </View>
        {banners.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
            {banners.map((b, i) => (
              <View key={i} style={{ width: 290, backgroundColor: C.white, borderRadius: 16, overflow: 'hidden' }}>
                {b.image && <Image source={{ uri: mediaUrl(b.image) }} style={{ height: 130 }} contentFit="cover" />}
                {b.title && <View style={{ padding: 10 }}><Text style={{ fontWeight: '700', color: C.navy }}>{b.title}</Text>{b.subtitle && <P small muted>{b.subtitle}</P>}</View>}
              </View>
            ))}
          </ScrollView>
        )}
        <View style={{ padding: 16, gap: 12 }}>
          <H2>Featured Umrah packages</H2>
          {pk.slice(0, 4).map((p) => <PackageCard key={p._id} p={p} />)}
          {!pk.length && <P muted>Packages will appear here soon.</P>}
          <H2>Latest group tickets</H2>
          {tk.slice(0, 3).map((t) => <TicketCard key={t._id} t={t} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
