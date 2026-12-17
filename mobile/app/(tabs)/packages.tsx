import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Package } from '@/lib/types';
import { PackageCard } from '@/components/cards';
import { Chips, Loading, P, Screen } from '@/components/ui';

const CITIES: [string, string][] = [['', 'All cities'], ['LHE', 'Lahore'], ['KHI', 'Karachi'], ['ISB', 'Islamabad'], ['PEW', 'Peshawar'], ['MUX', 'Multan'], ['LYP', 'Faisalabad'], ['SKT', 'Sialkot'], ['UET', 'Quetta']];
const CATS: [string, string][] = [['', 'All'], ['economy', 'Economy'], ['3-star', '3-star'], ['4-star', '4-star'], ['5-star', '5-star']];
const SORT: [string, string][] = [['price_asc', 'Lowest price'], ['price_desc', 'Highest price'], ['newest', 'Newest']];

export default function Packages() {
  const [city, setCity] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState('price_asc');
  const [list, setList] = useState<Package[]>();
  useEffect(() => {
    setList(undefined);
    const q = new URLSearchParams({ sort, ...(city && { city }), ...(cat && { category: cat }) });
    api<{ packages: Package[] }>(`/packages?${q}`).then((r) => setList(r.packages)).catch(() => setList([]));
  }, [city, cat, sort]);
  return (
    <Screen>
      <Chips value={city} options={CITIES} onChange={setCity} />
      <Chips value={cat} options={CATS} onChange={setCat} />
      <Chips value={sort} options={SORT} onChange={setSort} />
      {!list ? <Loading /> : list.map((p) => <PackageCard key={p._id} p={p} />)}
      {list && !list.length && <P muted>No packages match. Try another city, or build your own in the Calculator.</P>}
    </Screen>
  );
}
