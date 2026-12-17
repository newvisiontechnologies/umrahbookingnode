import type { Metadata } from 'next';
import { tryApi } from '@/lib/api';
import type { Ticket } from '@/lib/types';
import { TicketRow } from '@/components/Cards';

export const metadata: Metadata = { title: 'Umrah Group Tickets', description: 'Group tickets to Jeddah and Madinah from every Pakistani airport, with seats left and fares in PKR.' };

type SP = Promise<Record<string, string | undefined>>;

export default async function Tickets({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  const [data, meta] = await Promise.all([
    tryApi<{ tickets: Ticket[]; nearestDates: boolean }>(`/tickets?${q}`),
    tryApi<{ sectors: string[]; airlines: { name: string; code: string }[] }>('/tickets/sectors'),
  ]);
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Tickets</h1>
      {/* A plain GET form keeps the search in the address, so it can be shared on WhatsApp. */}
      <form className="card mt-4 grid gap-3 p-4 sm:grid-cols-5" action="/tickets">
        <label className="sm:col-span-2"><span className="label">Sector</span>
          <input className="input" name="sector" list="sectors" placeholder="e.g. ISB-JED" defaultValue={sp.sector} />
          <datalist id="sectors">{meta?.sectors.map((s) => <option key={s} value={s} />)}</datalist></label>
        <label><span className="label">Date</span><input type="date" className="input" name="date" defaultValue={sp.date} /></label>
        <label><span className="label">Airline</span>
          <select className="input" name="airline" defaultValue={sp.airline}><option value="">Any</option>{meta?.airlines.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></label>
        <button className="btn-primary self-end py-3">Search</button>
      </form>
      {data?.nearestDates && <p className="mt-4 text-sm text-amber-700">No tickets on that date, showing the nearest dates.</p>}
      <div className="mt-6 grid gap-3">{data?.tickets.map((t) => <TicketRow key={t._id} t={t} />)}</div>
      {!data?.tickets.length && <p className="mt-8 text-ink/60">No tickets found.</p>}
    </div>
  );
}
