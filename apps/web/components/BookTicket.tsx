'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn } from '@/lib/api';
import { pkr } from '@/lib/format';
import { TravellerCounts, ZERO, type Counts } from './TravellerCounts';

export function BookTicket({ ticketId, fares }: { ticketId: string; fares: { adult: number; child: number; infant: number } }) {
  const router = useRouter();
  const [c, setC] = useState<Counts>({ ...ZERO, adults: 1 });
  const [error, setError] = useState<string>();
  const total = c.adults * fares.adult + (c.childrenWithBed + c.childrenNoBed) * fares.child + c.infants * fares.infant;
  const book = async () => {
    if (!isLoggedIn()) return router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { method: 'POST', body: JSON.stringify({ type: 'ticket', ticketId, travellers: c }) });
      router.push(`/account?booking=${r.booking._id}`);
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="card mt-8 p-4 sm:p-6">
      <h2 className="text-xl font-bold">Book this ticket</h2>
      <div className="mt-4"><TravellerCounts value={c} onChange={setC} /></div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-4 flex items-center justify-between"><span>Total: <b className="text-2xl text-navy">{pkr(total)}</b></span><button className="btn-primary px-6 py-3" onClick={book}>Book now</button></div>
      <p className="mt-2 text-xs text-ink/60">Seats are held for at least 2 hours. Upload your payment receipt before the hold ends.</p>
    </section>
  );
}
