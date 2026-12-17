import type { Metadata } from 'next';
import Link from 'next/link';
import { tryApi } from '@/lib/api';
import type { Package } from '@/lib/types';
import { PackageCard } from '@/components/Cards';
import { AIRPORTS } from '@/lib/menu';

export const metadata: Metadata = { title: 'Umrah Packages', description: 'All Umrah packages from Pakistan with hotel distance, star category and price per person in PKR.' };

type SP = Promise<Record<string, string | undefined>>;

export default async function Packages({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  const data = await tryApi<{ packages: Package[] }>(`/packages?${q}`);
  const link = (k: string, v?: string) => {
    const n = new URLSearchParams(q);
    if (v) n.set(k, v); else n.delete(k);
    return `/umrah-packages?${n}`;
  };
  const Chip = ({ k, v, label }: { k: string; v?: string; label: string }) => (
    <Link href={link(k, v)} className={`chip ${sp[k] === v || (!v && !sp[k]) ? 'chip-on' : ''}`}>{label}</Link>
  );
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Umrah Packages</h1>
      <div className="mt-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="category" label="All stars" />{['economy', '3-star', '4-star', '5-star'].map((c) => <Chip key={c} k="category" v={c} label={c === 'economy' ? 'Economy' : c} />)}</div>
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="city" label="All cities" />{AIRPORTS.map(([c, n]) => <Chip key={c} k="city" v={c} label={n} />)}</div>
        <div className="flex gap-2 overflow-x-auto pb-1"><Chip k="days" label="Any duration" />{['15', '21', '28'].map((d) => <Chip key={d} k="days" v={d} label={`${d} days`} />)}
          <span className="mx-1 border-l" /><Chip k="sort" label="Price: low to high" /><Chip k="sort" v="price_desc" label="Price: high to low" /><Chip k="sort" v="newest" label="Newest" /></div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.packages.map((p) => <PackageCard key={p._id} p={p} />)}
      </div>
      {!data?.packages.length && <p className="mt-8 text-ink/60">No packages match these filters yet.</p>}
    </div>
  );
}
