import type { Metadata } from 'next';
import Link from 'next/link';
import { tryApi } from '@/lib/api';
import type { Hotel } from '@/lib/types';
import { HotelCard } from '@/components/Cards';

export const metadata: Metadata = { title: 'Makkah and Madinah Hotels', description: 'Umrah hotels in Makkah and Madinah with distance from Haram, star category and price per person in PKR.' };

type SP = Promise<Record<string, string | undefined>>;

export default async function Hotels({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  const data = await tryApi<{ hotels: Hotel[] }>(`/hotels?${q}`);
  const link = (k: string, v?: string) => { const n = new URLSearchParams(q); if (v) n.set(k, v); else n.delete(k); return `/hotels?${n}`; };
  const Chip = ({ k, v, label }: { k: string; v?: string; label: string }) => <Link href={link(k, v)} className={`chip ${sp[k] === v || (!v && !sp[k]) ? 'chip-on' : ''}`}>{label}</Link>;
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Hotels</h1>
      <div className="mt-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="city" label="All" /><Chip k="city" v="makkah" label="Makkah" /><Chip k="city" v="madinah" label="Madinah" /></div>
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="distance" label="Any distance" /><Chip k="distance" v="under300" label="Under 300 m" /><Chip k="distance" v="300to700" label="300–700 m" /><Chip k="distance" v="over700" label="700 m+" /><Chip k="distance" v="shuttle" label="Shuttle" /></div>
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="stars" label="All stars" /><Chip k="stars" v="0" label="Economy" />{['3', '4', '5'].map((s) => <Chip key={s} k="stars" v={s} label={`${s}-star`} />)}
          <span className="mx-1 border-l" /><Chip k="sort" label="Nearest to Haram" /><Chip k="sort" v="stars" label="Star rating" /><Chip k="sort" v="price" label="Lowest price" /></div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data?.hotels.map((h) => <HotelCard key={h._id} h={h} />)}</div>
      {!data?.hotels.length && <p className="mt-8 text-ink/60">No hotels match these filters yet.</p>}
    </div>
  );
}
