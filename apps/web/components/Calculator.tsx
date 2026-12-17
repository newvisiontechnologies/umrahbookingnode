'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn, openFile } from '@/lib/api';
import { date, pkr, sar } from '@/lib/format';
import type { RateCard, Ticket } from '@/lib/types';
import { RateCards } from './Cards';
import { TravellerCounts, ZERO, type Counts } from './TravellerCounts';

type HotelOpt = { _id: string; name: string; city: 'makkah' | 'madinah'; stars?: number };
type Stay = { city: 'makkah' | 'madinah'; hotelId: string; nights: number };
type RoomOption = { label: string; choice: unknown; totalSar: number | null };
type Quote = {
  travelDates: { from: string; to: string }; remainingNights: number; warnings: string[]; visaType: string;
  stays: { hotelName: string; city: string; checkIn: string; checkOut: string; nights: number; stars?: number; distanceM?: number; roomOptions: RoomOption[] }[];
  rateCards: RateCard[]; transport: { type: string; totalSar: number; vehicle?: { name: string; routes: { route: string; sar: number }[] } };
  ticket?: { sector: string; airline?: { name: string } }; group?: { totalPkr: number };
};

const ROUTES = ['JED-MAK', 'MAK-MED', 'MED-MAK', 'MAK-JED', 'MEDAIR-MEDHOTEL', 'MEDHOTEL-MEDAIR', 'ZIYARAT-MAK', 'ZIYARAT-MED'];

export function Calculator() {
  const router = useRouter();
  const [opts, setOpts] = useState<{ hotels: HotelOpt[]; vehicles: { _id: string; name: string; seats: number }[]; extras: { _id: string; name: string }[] }>();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketId, setTicketId] = useState('');
  const [startDate, setStart] = useState('');
  const [counts, setCounts] = useState<Counts>(ZERO);
  const [stays, setStays] = useState<Stay[]>([{ city: 'makkah', hotelId: '', nights: 4 }]);
  const [transport, setTransport] = useState<'bus' | 'private'>('bus');
  const [vehicleId, setVehicle] = useState('');
  const [routes, setRoutes] = useState<string[] | undefined>();
  const [extraIds, setExtras] = useState<string[]>([]);
  const [quote, setQuote] = useState<Quote>();
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<typeof opts>('/calculator/options').then(setOpts).catch(() => {});
    api<{ tickets: Ticket[] }>('/tickets').then((r) => setTickets(r.tickets)).catch(() => {});
  }, []);

  const ticket = tickets.find((t) => t._id === ticketId);
  const used = stays.reduce((s, x) => s + (x.nights || 0), 0);
  const request = useMemo(() => ({
    ticketId: ticketId || undefined, startDate: ticketId ? undefined : startDate || undefined, travellers: counts,
    stays: stays.map((s, i) => ({ ...s, choice: quote?.stays[i]?.roomOptions[picked[i] ?? -1]?.choice })),
    transport: transport === 'private' ? { type: 'private', vehicleId, routes } : { type: 'bus' }, extraIds,
  }), [ticketId, startDate, counts, stays, transport, vehicleId, routes, extraIds, quote, picked]);

  const calculate = async (withChoices = false) => {
    setError(undefined);
    try {
      const body = withChoices ? request : { ...request, stays: request.stays.map(({ choice: _c, ...s }) => s) };
      const q = await api<Quote>('/calculator/quote', { method: 'POST', body: JSON.stringify(body) });
      setQuote(q);
      if (!withChoices) setPicked(q.stays.map(() => 0));
    } catch (e) { setError((e as Error).message); }
  };

  useEffect(() => { if (quote && picked.length) calculate(true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [picked]);

  const book = async () => {
    if (!isLoggedIn()) return router.push('/login?next=/umrah-calculator');
    try {
      const r = await api<{ booking: { _id: string } }>('/me/bookings', { method: 'POST', body: JSON.stringify({ type: 'custom', ...request }) });
      router.push(`/account?booking=${r.booking._id}`);
    } catch (e) { setError((e as Error).message); }
  };
  const whatsapp = () => {
    if (!quote) return;
    const text = `Umrah Package Quote ${date(quote.travelDates.from)} – ${date(quote.travelDates.to)}\n` +
      quote.stays.map((s) => `${s.city === 'makkah' ? 'Makkah' : 'Madinah'} ${s.nights}N: ${s.hotelName}`).join('\n') + '\n' +
      quote.rateCards.map((c) => `${c.label}: ${pkr(c.pricePkr)}`).join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const set = (i: number, patch: Partial<Stay>) => setStays(stays.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-5">
        <div className="card p-4">
          <h2 className="font-bold">1. Flight</h2>
          <select className="input mt-2" value={ticketId} onChange={(e) => setTicketId(e.target.value)}>
            <option value="">No ticket, I will pick travel dates</option>
            {tickets.map((t) => <option key={t._id} value={t._id}>{t.sector} · {t.airline.name} · {date(t.departAt)} · {t.durationDays} days</option>)}
          </select>
          {!ticketId && <label className="mt-2 block"><span className="label">Arrival in Saudi Arabia</span><input type="date" className="input" value={startDate} onChange={(e) => setStart(e.target.value)} /></label>}
        </div>

        <div className="card p-4"><h2 className="mb-2 font-bold">2. Persons</h2><TravellerCounts value={counts} onChange={setCounts} /></div>

        <div className="card p-4">
          <div className="flex items-center justify-between"><h2 className="font-bold">3. Hotel stays</h2>
            {quote?.remainingNights != null && ticket && <span className="text-sm">Remaining nights: <b>{quote.remainingNights}</b></span>}
            {!ticket && <span className="text-sm text-ink/60">{used} nights</span>}</div>
          {stays.map((s, i) => (
            <div key={i} className="mt-3 grid grid-cols-[1fr_2fr_80px_auto] items-end gap-2">
              <select className="input" value={s.city} onChange={(e) => set(i, { city: e.target.value as Stay['city'], hotelId: '' })}><option value="makkah">Makkah</option><option value="madinah">Madinah</option></select>
              <select className="input" value={s.hotelId} onChange={(e) => set(i, { hotelId: e.target.value })}>
                <option value="">Choose hotel</option>{opts?.hotels.filter((h) => h.city === s.city).map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}
              </select>
              <input type="number" min={1} className="input" value={s.nights} onChange={(e) => set(i, { nights: Number(e.target.value) })} aria-label="Nights" />
              <button className="p-2 text-ink/50" onClick={() => setStays(stays.filter((_, k) => k !== i))} disabled={stays.length === 1} aria-label="Remove stay">✕</button>
            </div>
          ))}
          <button className="btn-outline mt-3 text-sm" onClick={() => setStays([...stays, { city: stays.at(-1)?.city === 'makkah' ? 'madinah' : 'makkah', hotelId: '', nights: 4 }])}>+ Add hotel stay</button>
        </div>

        <div className="card p-4">
          <h2 className="font-bold">4. Transport and extras</h2>
          <div className="mt-2 flex gap-2">
            <button className={`chip ${transport === 'bus' ? 'chip-on' : ''}`} onClick={() => setTransport('bus')}>Visa with bus</button>
            <button className={`chip ${transport === 'private' ? 'chip-on' : ''}`} onClick={() => setTransport('private')}>Private transport</button>
          </div>
          {transport === 'private' && (
            <div className="mt-3 space-y-2">
              <select className="input" value={vehicleId} onChange={(e) => setVehicle(e.target.value)}><option value="">Choose vehicle</option>{opts?.vehicles.map((v) => <option key={v._id} value={v._id}>{v.name} ({v.seats} seats)</option>)}</select>
              <div className="flex flex-wrap gap-2">{ROUTES.map((r) => {
                const on = routes?.includes(r);
                return <button key={r} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => setRoutes(on ? routes!.filter((x) => x !== r) : [...(routes ?? quote?.transport.vehicle?.routes.map((x) => x.route) ?? []), r])}>{r}</button>;
              })}</div>
              <p className="text-xs text-ink/60">Routes between your stays are ticked automatically; the visa switches to “without bus”.</p>
            </div>
          )}
          {opts?.extras.length ? <div className="mt-3 flex flex-wrap gap-2">{opts.extras.map((x) => {
            const on = extraIds.includes(x._id);
            return <button key={x._id} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => setExtras(on ? extraIds.filter((i) => i !== x._id) : [...extraIds, x._id])}>{x.name}</button>;
          })}</div> : null}
        </div>

        <button className="btn-primary w-full py-3 text-lg" onClick={() => calculate(false)} disabled={stays.some((s) => !s.hotelId)}>Calculate</button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <div>
        {quote ? (
          <div className="card overflow-hidden lg:sticky lg:top-20">
            <div className="bg-navy p-4 text-white"><h2 className="text-lg font-bold text-white">Umrah Package Quote</h2><p className="text-sm text-white/80">{date(quote.travelDates.from)} – {date(quote.travelDates.to)}</p></div>
            <div className="space-y-3 p-4">
              {quote.warnings.map((w) => <p key={w} className="text-sm text-amber-700">{w}</p>)}
              {quote.stays.map((s, i) => (
                <div key={i} className="rounded-xl border border-black/5 p-3">
                  <div className="text-xs font-semibold uppercase text-brand">{s.city === 'makkah' ? 'Makkah' : 'Madinah'} · {s.nights} nights · {date(s.checkIn)} – {date(s.checkOut)}</div>
                  <div className="font-semibold">{s.hotelName}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">{s.roomOptions.map((o, j) => <button key={o.label} className={`chip text-xs ${picked[i] === j ? 'chip-on' : ''}`} onClick={() => setPicked(picked.map((p, k) => (k === i ? j : p)))}>{o.label}</button>)}</div>
                </div>
              ))}
              <RateCards cards={quote.rateCards} />
              <p className="text-sm text-ink/70">Visa: {quote.visaType === 'with_bus' ? 'with bus' : 'without bus'}{quote.ticket ? ` · Flight: ${quote.ticket.airline?.name ?? ''} ${quote.ticket.sector}` : ''}</p>
              {quote.transport.vehicle && <p className="text-sm">Private transport ({quote.transport.vehicle.name}): <b>{sar(quote.transport.totalSar)}</b> for the vehicle</p>}
              <div className="flex items-center justify-between border-t pt-3"><span>Group total</span><b className="text-2xl text-navy">{pkr(quote.group?.totalPkr)}</b></div>
              <div className="grid grid-cols-3 gap-2">
                <button className="btn-primary" onClick={book} disabled={!quote.group}>Book now</button>
                <button className="btn-outline" onClick={() => openFile('/calculator/quote.pdf', { method: 'POST', body: JSON.stringify(request) }, 'umrah-package-quote.pdf').catch((e) => setError(e.message))}>Download PDF</button>
                <button className="btn-outline" onClick={whatsapp}>WhatsApp</button>
              </div>
            </div>
          </div>
        ) : <div className="card grid h-full min-h-48 place-items-center p-6 text-center text-ink/60">Fill in the steps and press Calculate to see your quote.</div>}
      </div>
    </div>
  );
}
