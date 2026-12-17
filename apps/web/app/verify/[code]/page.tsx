import type { Metadata } from 'next';
import { tryApi } from '@/lib/api';
import { date } from '@/lib/format';

export const metadata: Metadata = { title: 'Voucher check', robots: { index: false } };

type Verified = {
  voucherNo: string; status: string; bookingStatus: string; issuedAt: string; bookingRef: string; packageTitle?: string; agent?: string; shirka?: string;
  travellers: { name: string; type: string; passportNo: string | null; visaStatus: string }[];
  flights: { direction: string; airline: string; flightNo: string; from: string; to: string; depart: string }[];
  hotels: { city: string; name: string; checkIn: string; checkOut: string; nights: number; room: string }[];
};

/** Opened from the QR code on every voucher: shows whether it is genuine. */
export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const v = /^[\w-]{8,20}$/.test(code) ? await tryApi<Verified>(`/verify/${code}`) : undefined;
  if (!v) {
    return (
      <div className="container-x py-12">
        <div className="card mx-auto max-w-xl p-6 text-center">
          <div className="text-5xl" aria-hidden>⚠️</div>
          <h1 className="mt-2 text-2xl font-bold">Voucher not found</h1>
          <p className="mt-2 text-ink/70">This code does not match any voucher issued by Umrahbooking.pk. Please call us to check your booking.</p>
        </div>
      </div>
    );
  }
  const valid = !['cancelled'].includes(v.bookingStatus);
  return (
    <div className="container-x py-8">
      <div className="card mx-auto max-w-3xl overflow-hidden">
        <div className={`${valid ? 'bg-brand' : 'bg-red-600'} p-5 text-white`}>
          <div className="text-sm font-semibold uppercase tracking-wide opacity-90">{valid ? 'Genuine voucher' : 'Voucher cancelled'}</div>
          <h1 className="text-2xl font-bold text-white">{v.voucherNo}</h1>
          <p className="text-sm text-white/90">Booking {v.bookingRef} · issued {date(v.issuedAt)}{v.status === 'reissued' ? ' (re-issued)' : ''}</p>
        </div>
        <div className="space-y-5 p-5">
          {(v.packageTitle || v.agent || v.shirka) && (
            <dl className="grid gap-2 sm:grid-cols-3">
              {v.packageTitle && <div><dt className="text-xs text-ink/60">Package</dt><dd className="font-semibold">{v.packageTitle}</dd></div>}
              {v.agent && <div><dt className="text-xs text-ink/60">Agent</dt><dd className="font-semibold">{v.agent}</dd></div>}
              {v.shirka && <div><dt className="text-xs text-ink/60">Shirka</dt><dd className="font-semibold">{v.shirka}</dd></div>}
            </dl>
          )}
          <section>
            <h2 className="text-lg font-bold">Travellers</h2>
            <ul className="mt-2 divide-y rounded-xl border border-black/5">
              {v.travellers.map((t, i) => <li key={i} className="flex flex-wrap justify-between gap-2 p-3 text-sm"><span className="font-semibold">{t.name}</span><span className="text-ink/60">{t.passportNo ?? ''} · <span className="capitalize">{t.type}</span> · visa {t.visaStatus.replace('_', ' ')}</span></li>)}
            </ul>
          </section>
          {v.flights.length > 0 && (
            <section>
              <h2 className="text-lg font-bold">Flights</h2>
              <ul className="mt-2 space-y-1 text-sm">{v.flights.map((f, i) => <li key={i}>{f.direction === 'out' ? 'Outbound' : 'Return'}: {f.airline} {f.flightNo} · {f.from}–{f.to} · {f.depart}</li>)}</ul>
            </section>
          )}
          {v.hotels.length > 0 && (
            <section>
              <h2 className="text-lg font-bold">Hotels</h2>
              <ul className="mt-2 space-y-1 text-sm">{v.hotels.map((h, i) => <li key={i}><b>{h.city === 'makkah' ? 'Makkah' : 'Madinah'}</b> · {h.name} · {date(h.checkIn)} – {date(h.checkOut)} ({h.nights} nights, {h.room})</li>)}</ul>
            </section>
          )}
          <p className="text-xs text-ink/60">Passport numbers are partly hidden. Hujjaj Umrah Booking (Pvt) Ltd · umrahbooking.pk</p>
        </div>
      </div>
    </div>
  );
}
