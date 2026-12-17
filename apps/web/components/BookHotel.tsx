'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn } from '@/lib/api';
import { pkr } from '@/lib/format';
import { TravellerCounts, ZERO, type Counts } from './TravellerCounts';

type Option = { label: string; choice: unknown; totalPkr: number; perPersonPkr: number; totalRooms: number };

/** Hotel-only booking: shows only the room options that fit the group. */
export function BookHotel({ hotelId }: { hotelId: string }) {
  const router = useRouter();
  const [checkIn, setIn] = useState('');
  const [checkOut, setOut] = useState('');
  const [counts, setCounts] = useState<Counts>(ZERO);
  const [options, setOptions] = useState<Option[]>();
  const [missing, setMissing] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  const search = async () => {
    setError(undefined);
    try {
      const q = new URLSearchParams({ checkIn, checkOut, ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, String(v)])) });
      const r = await api<{ options: Option[]; missing: string[] }>(`/hotels/${hotelId}/options?${q}`);
      setOptions(r.options);
      setMissing(r.missing);
    } catch (e) { setError((e as Error).message); }
  };
  const book = async (o: Option) => {
    if (!isLoggedIn()) return router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { method: 'POST', body: JSON.stringify({ type: 'hotel', hotelId, checkIn, checkOut, travellers: counts, choice: o.choice }) });
      router.push(`/account?booking=${r.booking._id}`);
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <section className="card mt-8 p-4 sm:p-6">
      <h2 className="text-xl font-bold">Book this hotel</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label><span className="label">Check-in</span><input type="date" className="input" value={checkIn} onChange={(e) => setIn(e.target.value)} /></label>
        <label><span className="label">Check-out</span><input type="date" className="input" value={checkOut} onChange={(e) => setOut(e.target.value)} /></label>
      </div>
      <div className="mt-3"><TravellerCounts value={counts} onChange={setCounts} /></div>
      <button className="btn-primary mt-4" onClick={search} disabled={!checkIn || !checkOut}>Show room options</button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {missing.length > 0 && <p className="mt-3 text-sm text-amber-700">Rates are not available yet for: {missing.join(', ')}</p>}
      {options && (
        <div className="mt-4 grid gap-2">
          {options.map((o) => (
            <div key={o.label} className="flex items-center justify-between rounded-xl border border-black/10 p-3">
              <div><div className="font-semibold">{o.label}</div><div className="text-sm text-ink/60">{pkr(o.perPersonPkr)} per person</div></div>
              <div className="flex items-center gap-3"><b className="text-navy">{pkr(o.totalPkr)}</b><button className="btn-primary py-2 text-sm" onClick={() => book(o)}>Book</button></div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
