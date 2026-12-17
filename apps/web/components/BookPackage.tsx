'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn } from '@/lib/api';
import { pkr } from '@/lib/format';
import { TravellerCounts, ZERO, type Counts } from './TravellerCounts';

type Choice = { kind: 'sharing' } | { kind: 'rooms'; rooms: { size: number; count: number }[] };
type Option = { label: string; choice: Choice; totalSar: number | null };
type Quote = { stays: { hotelName: string; city: string; roomOptions: Option[] }[]; group?: { totalPkr: number } };

/** Book now on a package: persons, then a room option per hotel stay, then the group total. */
export function BookPackage({ packageId }: { packageId: string; stays: { city: string; hotel: string }[] }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Counts>(ZERO);
  const [quote, setQuote] = useState<Quote>();
  const [picked, setPicked] = useState<number[]>([]);
  const [total, setTotal] = useState<number>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTotal(undefined);
    api<Quote>(`/packages/by-id/${packageId}/quote`, { method: 'POST', body: JSON.stringify({ travellers: counts }) })
      .then((q) => { setQuote(q); setPicked(q.stays.map(() => 0)); setError(undefined); })
      .catch((e) => setError(e.message));
  }, [packageId, counts]);

  useEffect(() => {
    if (!quote || picked.length !== quote.stays.length) return;
    const choices = quote.stays.map((s, i) => s.roomOptions[picked[i]!]?.choice);
    if (choices.some((c) => !c)) return;
    api<Quote>(`/packages/by-id/${packageId}/quote`, { method: 'POST', body: JSON.stringify({ travellers: counts, choices }) })
      .then((q) => setTotal(q.group?.totalPkr))
      .catch((e) => setError(e.message));
  }, [quote, picked, packageId, counts]);

  const book = async () => {
    if (!isLoggedIn()) return router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
    setBusy(true);
    try {
      const choice = quote!.stays.map((s, i) => s.roomOptions[picked[i]!]!.choice);
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { method: 'POST', body: JSON.stringify({ type: 'package', packageId, travellers: counts, choice }) });
      router.push(`/account?booking=${r.booking._id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="book" className="card mt-8 p-4 sm:p-6">
      <h2 className="text-xl font-bold">Book this package</h2>
      <div className="mt-4"><TravellerCounts value={counts} onChange={setCounts} /></div>
      {quote?.stays.map((s, i) => (
        <div key={i} className="mt-4">
          <span className="label">{s.hotelName} ({s.city === 'makkah' ? 'Makkah' : 'Madinah'}): room option</span>
          <div className="flex flex-wrap gap-2">
            {s.roomOptions.map((o, j) => (
              <button key={o.label} type="button" onClick={() => setPicked(picked.map((p, k) => (k === i ? j : p)))} className={`chip ${picked[i] === j ? 'chip-on' : ''}`}>{o.label}</button>
            ))}
          </div>
        </div>
      ))}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>Group total: <b className="text-2xl text-navy">{pkr(total)}</b></div>
        <button className="btn-primary px-6 py-3" onClick={book} disabled={busy || total == null}>Book now</button>
      </div>
      <p className="mt-2 text-xs text-ink/60">Pay at least 30% advance by bank transfer after our team accepts your booking.</p>
    </section>
  );
}
