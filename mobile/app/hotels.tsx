import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Hotel } from '@/lib/types';
import { HotelCard } from '@/components/cards';
import { Chips, Loading, P, Screen } from '@/components/ui';

export default function Hotels() {
  const [city, setCity] = useState<'' | 'makkah' | 'madinah'>('makkah');
  const [dist, setDist] = useState('');
  const [stars, setStars] = useState('');
  const [list, setList] = useState<Hotel[]>();
  useEffect(() => {
    setList(undefined);
    const q = new URLSearchParams({ ...(city && { city }), ...(dist && { distance: dist }), ...(stars && { stars }) });
    api<{ hotels: Hotel[] }>(`/hotels?${q}`).then((r) => setList(r.hotels)).catch(() => setList([]));
  }, [city, dist, stars]);
  return (
    <Screen>
      <Chips value={city} options={[['makkah', 'Makkah'], ['madinah', 'Madinah'], ['', 'Both']]} onChange={setCity} />
      <Chips value={dist} options={[['', 'Any distance'], ['under300', 'Under 300 m'], ['300to700', '300–700 m'], ['over700', 'Over 700 m'], ['shuttle', 'Shuttle']]} onChange={setDist} />
      <Chips value={stars} options={[['', 'Any stars'], ['5', '5-star'], ['4', '4-star'], ['3', '3-star'], ['0', 'Economy']]} onChange={setStars} />
      {!list ? <Loading /> : list.map((h) => <HotelCard key={h._id} h={h} />)}
      {list && !list.length && <P muted>No hotels match these filters.</P>}
    </Screen>
  );
}
