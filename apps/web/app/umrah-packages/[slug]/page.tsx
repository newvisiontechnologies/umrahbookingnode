import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tryApi } from '@/lib/api';
import type { Package } from '@/lib/types';
import { RateCards, Stars } from '@/components/Cards';
import { airportTime, cityName, distance, pkr } from '@/lib/format';
import { BookPackage } from '@/components/BookPackage';

type Data = { package: Package & { ticket?: { legs: { direction: string; flightNo: string; from: string; to: string; departAt: string; arriveAt: string }[]; airline?: { name: string }; baggage?: string } }; seo: { title: string; description: string } };
type P = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: P }): Promise<Metadata> {
  const d = await tryApi<Data>(`/packages/${(await params).slug}`);
  return d ? { title: { absolute: d.seo.title }, description: d.seo.description, alternates: { canonical: `/umrah-packages/${d.package.slug}` } } : {};
}

export default async function PackagePage({ params }: { params: P }) {
  const d = await tryApi<Data>(`/packages/${(await params).slug}`);
  if (!d) notFound();
  const p = d.package;
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'TouristTrip', name: p.title,
    offers: { '@type': 'Offer', price: p.prices?.fromPkr, priceCurrency: 'PKR' },
  };
  return (
    <div className="container-x py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="text-sm font-semibold uppercase text-brand">{p.durationDays} days · from {p.departureCity}</p>
      <h1 className="text-3xl font-bold">{p.title}</h1>
      <p className="mt-1 text-ink/60">from <b className="text-2xl text-navy">{pkr(p.prices?.fromPkr)}</b> per person</p>

      <section className="mt-6">
        <h2 className="mb-3 text-xl font-bold">Hotels in travel order</h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {p.stays.map((s) => (
            <li key={s.order} className="card p-4">
              <div className="text-xs font-semibold uppercase text-brand">{cityName(s.city)} · {s.nights} nights</div>
              <div className="font-semibold">{s.hotel.name}</div>
              <div className="text-sm text-ink/60"><Stars n={s.hotel.stars} /> · {distance(s.hotel.distanceM, s.hotel.shuttle)}</div>
            </li>
          ))}
        </ol>
      </section>

      {p.ticket && (
        <section className="mt-6">
          <h2 className="mb-3 text-xl font-bold">Flights{p.ticket.airline ? ` · ${p.ticket.airline.name}` : ''}</h2>
          <div className="card divide-y">
            {p.ticket.legs.map((l) => (
              <div key={l.flightNo + l.departAt} className="flex justify-between p-3 text-sm"><span className="font-semibold">{l.flightNo} {l.from} → {l.to}</span><span>{airportTime(l.departAt, l.from)}</span></div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-xl font-bold">Price per person</h2>
        <RateCards cards={p.prices?.rateCards} />
        {p.inclusions?.length ? <p className="mt-3 text-sm text-ink/70">Included: {p.inclusions.join(', ')}</p> : null}
      </section>

      <BookPackage packageId={p._id} stays={p.stays.map((s) => ({ city: s.city, hotel: s.hotel.name }))} />
    </div>
  );
}
