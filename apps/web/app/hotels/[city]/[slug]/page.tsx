import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tryApi } from '@/lib/api';
import type { Hotel, Package } from '@/lib/types';
import { HotelCard, PackageCard, Stars } from '@/components/Cards';
import { cityName, distance, pkr, sar } from '@/lib/format';
import { BookHotel } from '@/components/BookHotel';

type Data = { hotel: Hotel & { occupancies?: unknown[]; seo?: { ogImage?: string } }; rates: { label: string; perPersonSar: number; perPersonPkr: number }[]; packages: Package[]; nearby: Hotel[]; seo: { title: string; description: string } };
type P = Promise<{ city: string; slug: string }>;

export async function generateMetadata({ params }: { params: P }): Promise<Metadata> {
  const { city, slug } = await params;
  const d = await tryApi<Data>(`/hotels/${city}/${slug}`);
  if (!d) return {};
  const img = d.hotel.seo?.ogImage ?? d.hotel.photos?.[0]?.url;
  return { title: { absolute: d.seo.title }, description: d.seo.description, alternates: { canonical: `/hotels/${city}/${slug}` }, openGraph: img ? { images: [img] } : undefined };
}

export default async function HotelPage({ params }: { params: P }) {
  const { city, slug } = await params;
  const d = await tryApi<Data>(`/hotels/${city}/${slug}`);
  if (!d) notFound();
  const h = d.hotel;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Hotel', name: h.name, address: h.address, starRating: h.stars ? { '@type': 'Rating', ratingValue: h.stars } : undefined, image: h.photos?.map((p) => p.url) };
  return (
    <div className="container-x py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="text-sm font-semibold uppercase text-brand">{cityName(h.city)} · {distance(h.distanceM, h.shuttle)}</p>
      <h1 className="text-3xl font-bold">{h.name}</h1>
      <p className="mt-1 text-ink/70"><Stars n={h.stars} /> {h.address && `· ${h.address}`}</p>

      {h.photos?.length ? (
        <div className="mt-4 flex snap-x gap-3 overflow-x-auto pb-2">
          {h.photos.map((p) => <img key={p.url} src={p.url} alt={p.alt ?? h.name} className="h-56 w-80 shrink-0 snap-start rounded-2xl object-cover" loading="lazy" />)}
        </div>
      ) : null}

      {d.rates.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-xl font-bold">Current rates per person per night</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {d.rates.map((r) => <div key={r.label} className="card p-4 text-center"><div className="font-semibold text-navy">{r.label}</div><div className="mt-1 text-lg font-bold">{pkr(r.perPersonPkr)}</div><div className="text-xs text-ink/50">{sar(r.perPersonSar)}</div></div>)}
          </div>
        </section>
      )}

      {h.description && <section className="prose mt-6 max-w-none whitespace-pre-line text-ink/80">{h.description}</section>}
      {h.facilities?.length ? <div className="mt-4 flex flex-wrap gap-2">{h.facilities.map((f) => <span key={f} className="chip">{f}</span>)}</div> : null}

      <BookHotel hotelId={h._id} />

      {d.packages.length > 0 && <section className="mt-10"><h2 className="mb-3 text-xl font-bold">Packages with this hotel</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.packages.map((p) => <PackageCard key={p._id} p={{ ...p, stays: [] }} />)}</div></section>}
      {d.nearby.length > 0 && <section className="mt-10"><h2 className="mb-3 text-xl font-bold">Other hotels in {cityName(h.city)}</h2><div className="grid gap-3 sm:grid-cols-3">{d.nearby.map((n) => <HotelCard key={n._id} h={n} />)}</div></section>}
    </div>
  );
}
