import { notFound } from 'next/navigation';
import { tryApi } from '@/lib/api';
import type { Ticket } from '@/lib/types';
import { airportTime, pkr } from '@/lib/format';
import { BookTicket } from '@/components/BookTicket';

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const d = await tryApi<{ ticket: Ticket }>(`/tickets/${(await params).id}`);
  if (!d) notFound();
  const t = d.ticket;
  return (
    <div className="container-x py-8">
      <p className="text-sm font-semibold uppercase text-brand">{t.airline.name} · {t.durationDays} days · {t.seatsLeft} seats left</p>
      <h1 className="text-3xl font-bold">{t.sector}</h1>
      <div className="card mt-4 divide-y">
        {t.legs.map((l) => (
          <div key={l.flightNo + l.departAt} className="grid gap-1 p-4 text-sm sm:grid-cols-3">
            <b>{l.flightNo} · {l.from} → {l.to}</b><span>Departs {airportTime(l.departAt, l.from)}</span><span>Arrives {airportTime(l.arriveAt, l.to)}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        {(['adult', 'child', 'infant'] as const).map((k) => <div key={k} className="card p-3"><div className="text-sm capitalize text-ink/60">{k}</div><b className="text-navy">{pkr(t.fares[k])}</b></div>)}
      </div>
      {t.baggage && <p className="mt-3 text-sm text-ink/70">Baggage: {t.baggage}</p>}
      <BookTicket ticketId={t._id} fares={t.fares} />
    </div>
  );
}
