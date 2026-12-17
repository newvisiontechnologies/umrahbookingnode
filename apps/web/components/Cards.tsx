import Link from 'next/link';
import type { Hotel, Package, Ticket } from '@/lib/types';
export { RateCards } from './RateCards';
import { airportTime, cityName, date, distance, pkr, starsLabel } from '@/lib/format';

export function Stars({ n }: { n?: number }) {
  if (!n) return <span className="text-xs font-semibold text-ink/60">Economy</span>;
  return <span className="text-amber-500" aria-label={`${n} star`}>{'★'.repeat(n)}</span>;
}

export function PackageCard({ p }: { p: Package }) {
  const img = p.images?.[0];
  return (
    <Link href={`/umrah-packages/${p.slug}`} className="card group overflow-hidden transition hover:shadow-md">
      <div className="aspect-[16/9] bg-gradient-to-br from-navy to-brand">
        {img && <img src={img.url} alt={img.alt ?? p.title} className="h-full w-full object-cover" loading="lazy" />}
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between text-xs font-semibold uppercase text-brand">
          <span>{p.durationDays} days · {p.departureCity}</span><span className="rounded bg-gold px-2 py-0.5 text-navy">{p.category}</span>
        </div>
        <h3 className="mt-1 font-semibold group-hover:text-brand">{p.title}</h3>
        <ul className="mt-2 space-y-0.5 text-sm text-ink/70">
          {p.stays?.map((s) => <li key={s.order}>{cityName(s.city)} {s.nights}N · {s.hotel?.name} <span className="text-ink/50">({distance(s.hotel?.distanceM, s.hotel?.shuttle)})</span></li>)}
        </ul>
        <p className="mt-3 text-sm text-ink/60">from <span className="text-xl font-bold text-navy">{pkr(p.prices?.fromPkr)}</span> /person</p>
      </div>
    </Link>
  );
}

export function HotelCard({ h }: { h: Hotel }) {
  const img = h.photos?.[0];
  return (
    <Link href={`/hotels/${h.city}/${h.slug}`} className="card flex gap-3 overflow-hidden p-3 transition hover:shadow-md sm:flex-col sm:p-0">
      <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-navy to-brand sm:aspect-[16/10] sm:h-auto sm:w-full sm:rounded-none">
        {img && <img src={img.url} alt={img.alt ?? h.name} className="h-full w-full object-cover" loading="lazy" />}
      </div>
      <div className="min-w-0 sm:p-4">
        <h3 className="truncate font-semibold">{h.name}</h3>
        <p className="text-sm text-ink/60">{cityName(h.city)} · <Stars n={h.stars} /> · {distance(h.distanceM, h.shuttle)}</p>
        {h.shortDescription && <p className="mt-1 line-clamp-2 text-sm text-ink/70">{h.shortDescription}</p>}
        {h.fromPkr != null && <p className="mt-1 text-sm">from <b className="text-navy">{pkr(h.fromPkr)}</b> <span className="text-ink/50">/person/night</span></p>}
      </div>
    </Link>
  );
}

export function TicketRow({ t }: { t: Ticket }) {
  const out = t.legs.filter((l) => l.direction === 'out');
  const back = t.legs.filter((l) => l.direction === 'return');
  const via = out.length > 1 ? ` via ${out.slice(0, -1).map((l) => l.to).join(', ')}` : '';
  return (
    <div className="card grid gap-3 p-4 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-center">
      <div>
        <div className="text-xs font-semibold uppercase text-brand">{t.airline?.name} · {t.durationDays} days</div>
        <div className="text-lg font-bold text-navy">{out[0]?.from}–{out.at(-1)?.to}–{back.at(-1)?.to}<span className="text-sm font-normal text-ink/60">{via}</span></div>
      </div>
      <div className="text-sm"><div className="text-ink/50">Departure</div>{airportTime(out[0]!.departAt, out[0]!.from)}</div>
      <div className="text-sm"><div className="text-ink/50">Return</div>{airportTime(back[0]!.departAt, back[0]!.from)}</div>
      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <div className="text-right"><div className="text-lg font-bold text-navy">{pkr(t.fares.adult)}</div><div className="text-xs text-ink/60">{t.seatsLeft} seats left</div></div>
        <div className="flex gap-2">
          <Link href={`/tickets/${t._id}`} className="btn-primary py-2 text-sm">Book now</Link>
          <Link href={`/umrah-packages?ticket=${t._id}`} className="btn-outline py-2 text-sm">Packages</Link>
        </div>
      </div>
    </div>
  );
}

export { date, starsLabel };
