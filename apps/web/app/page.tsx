import Link from 'next/link';
import { mediaUrl, tryApi, type SiteContent } from '@/lib/api';
import type { Package, Ticket } from '@/lib/types';
import { PackageCard, TicketRow } from '@/components/Cards';
import { QuickSearch } from '@/components/QuickSearch';

export default async function Home() {
  const [pk, tk, st] = await Promise.all([tryApi<{ packages: Package[] }>('/packages'), tryApi<{ tickets: Ticket[] }>('/tickets'), tryApi<{ content?: SiteContent }>('/settings')]);
  const banners = st?.content?.banners ?? [];
  return (
    <>
      <section className="relative overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(31,160,85,.45),transparent_60%)]" />
        <div className="container-x relative py-14 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold">Pakistan&apos;s 1st Umrah Portal</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold text-white sm:text-5xl">Book your Umrah with hotels you can see and prices you can trust</h1>
          <p className="mt-3 max-w-xl text-white/80">Packages, Makkah and Madinah hotels and group tickets from every Pakistani airport. All prices in PKR.</p>
          <QuickSearch />
        </div>
      </section>

      {banners.length > 0 && (
        <section className="container-x mt-8 flex snap-x gap-4 overflow-x-auto pb-2" aria-label="Offers">
          {banners.map((b, i) => (
            <a key={i} href={b.link || '#'} className="card relative min-w-[85%] snap-start overflow-hidden sm:min-w-[48%]">
              {b.image && <img src={mediaUrl(b.image)} alt="" className="h-40 w-full object-cover sm:h-48" />}
              {(b.title || b.subtitle) && <div className="p-4"><b className="text-navy">{b.title}</b>{b.subtitle && <p className="text-sm text-ink/70">{b.subtitle}</p>}</div>}
            </a>
          ))}
        </section>
      )}

      <section className="container-x mt-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl font-bold">Featured Umrah packages</h2><Link href="/umrah-packages" className="text-sm font-semibold text-brand">View all</Link></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pk?.packages.slice(0, 6).map((p) => <PackageCard key={p._id} p={p} />) ?? <p className="text-ink/60">Packages will appear here soon.</p>}
        </div>
      </section>

      <section className="container-x mt-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl font-bold">Latest group tickets</h2><Link href="/tickets" className="text-sm font-semibold text-brand">All tickets</Link></div>
        <div className="mt-4 grid gap-3">{tk?.tickets.slice(0, 4).map((t) => <TicketRow key={t._id} t={t} />)}</div>
      </section>

      <section className="container-x mt-12 grid gap-4 sm:grid-cols-2">
        <Link href="/umrah-calculator" className="card flex flex-col justify-between bg-brand p-6 text-white">
          <h2 className="text-xl font-bold text-white">Umrah Calculator</h2>
          <p className="mt-2 text-white/85">Pick your ticket, hotels and nights and see the price per person for Sharing, Quad, Triple and Double instantly.</p>
          <span className="mt-4 font-semibold">Build my package →</span>
        </Link>
        <Link href="/hajj" className="card flex flex-col justify-between bg-gold p-6">
          <span className="text-xs font-semibold uppercase text-navy/70">Hajj 2027 is full</span>
          <h2 className="text-xl font-bold">Register for Hajj 2028</h2>
          <p className="mt-2 text-navy/80">Submit your registration form now and our team will contact you.</p>
          <span className="mt-4 font-semibold text-navy">Register →</span>
        </Link>
      </section>

      <section className="container-x mt-12">
        <h2 className="text-2xl font-bold">Why choose us</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ['Registered company', 'Hujjaj Umrah Booking (Private) Limited, Registration No. 0212038, Government of Pakistan.'],
            ['Clear prices', 'See every hotel, its distance from Haram and the price per person before you book.'],
            ['Pay safely', 'Pay an advance by bank transfer, upload the receipt, and track everything in My Account.'],
          ].map(([t, d]) => <div key={t} className="card p-5"><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-ink/70">{d}</p></div>)}
        </div>
      </section>
    </>
  );
}
