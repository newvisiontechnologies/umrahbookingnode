'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn, setToken } from '@/lib/api';
import { date, pkr } from '@/lib/format';

type Booking = { _id: string; ref: string; type: string; status: string; totalPkr: number; paidPkr: number; balancePkr: number; minAdvancePkr: number; departDate?: string; holdUntil?: string; travellers: { _id: string; name: string; type: string; visaStatus: string }[]; items: { kind: string; label?: string; city?: string; nights?: number }[] };
type Bank = { _id: string; bankName: string; accountTitle: string; accountNo: string; iban?: string };

const STATUS: Record<string, string> = { pending: 'Waiting for approval', accepted: 'Accepted, awaiting payment', confirmed: 'Confirmed', voucher_issued: 'Voucher issued', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled', expired: 'Expired' };

export default function Account() {
  const router = useRouter();
  const [me, setMe] = useState<{ name: string; mobile: string; type: string }>();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [open, setOpen] = useState<string>();
  const [banks, setBanks] = useState<Bank[]>([]);

  const load = useCallback(async () => {
    const [m, b, s] = await Promise.all([api<{ user: typeof me }>('/auth/me'), api<{ bookings: Booking[] }>('/me/bookings'), api<{ bankAccounts: Bank[] }>('/settings')]);
    setMe(m.user); setBookings(b.bookings); setBanks(s.bankAccounts);
  }, []);

  useEffect(() => {
    if (!isLoggedIn()) { router.replace('/login?next=/account'); return; }
    setOpen(new URLSearchParams(location.search).get('booking') ?? undefined);
    load().catch(() => { setToken(null); router.replace('/login?next=/account'); });
  }, [load, router]);

  return (
    <div className="container-x py-8">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold">My Account</h1>{me && <p className="text-ink/60">{me.name} · {me.mobile}{me.type === 'agent' ? ' · Agent' : ''}</p>}</div>
        <button className="btn-outline text-sm" onClick={() => { setToken(null); router.push('/'); }}>Logout</button>
      </div>
      <h2 className="mt-8 text-xl font-bold">My Bookings</h2>
      <div className="mt-3 grid gap-3">
        {bookings.map((b) => (
          <div key={b._id} className="card p-4">
            <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(open === b._id ? undefined : b._id)}>
              <div><div className="font-semibold text-navy">{b.ref} · <span className="capitalize">{b.type}</span></div><div className="text-sm text-ink/60">{b.departDate ? date(b.departDate) : ''} · {STATUS[b.status] ?? b.status}</div></div>
              <div className="text-right"><b>{pkr(b.totalPkr)}</b><div className="text-xs text-ink/60">Balance {pkr(b.balancePkr)}</div></div>
            </button>
            {open === b._id && <BookingDetail b={b} banks={banks} onChange={load} />}
          </div>
        ))}
        {!bookings.length && <p className="text-ink/60">No bookings yet.</p>}
      </div>
    </div>
  );
}

function BookingDetail({ b, banks, onChange }: { b: Booking; banks: Bank[]; onChange: () => void }) {
  const [amount, setAmount] = useState(String(Math.max(b.minAdvancePkr - b.paidPkr, 0) || b.balancePkr));
  const [file, setFile] = useState<File>();
  const [msg, setMsg] = useState<string>();
  const upload = async () => {
    if (!file) return;
    const fd = new FormData();
    fd.set('amountPkr', amount); fd.set('receipt', file);
    try { await api(`/me/bookings/${b._id}/payments`, { method: 'POST', body: fd }); setMsg('Receipt uploaded. Our team will verify it.'); onChange(); }
    catch (e) { setMsg((e as Error).message); }
  };
  const canPay = !['rejected', 'cancelled', 'expired', 'completed'].includes(b.status) && b.balancePkr > 0;
  return (
    <div className="mt-4 space-y-4 border-t pt-4 text-sm">
      <ul className="space-y-1">{b.items.filter((i) => i.kind === 'hotel' || i.kind === 'ticket').map((i, k) => <li key={k}>{i.kind === 'hotel' ? `${i.city === 'makkah' ? 'Makkah' : 'Madinah'} ${i.nights}N · ` : 'Flight · '}{i.label}</li>)}</ul>
      {b.travellers.length > 0 && <div><b>Visa status</b><ul>{b.travellers.map((t) => <li key={t._id}>{t.name}: {t.visaStatus.replace('_', ' ')}</li>)}</ul></div>}
      {b.holdUntil && b.status === 'pending' && <p className="text-amber-700">Seats held until {new Date(b.holdUntil).toLocaleString('en-GB')}. Upload your receipt before then.</p>}
      {canPay && (
        <div className="rounded-xl bg-mist p-3">
          <p>Pay at least <b>{pkr(Math.max(b.minAdvancePkr - b.paidPkr, 0))}</b> to confirm. Bank accounts:</p>
          <ul className="mt-2 space-y-1">{banks.map((k) => <li key={k._id}><b>{k.bankName}</b> · {k.accountTitle} · {k.accountNo}{k.iban ? ` · ${k.iban}` : ''}</li>)}</ul>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount paid" />
            <input className="input" type="file" accept="image/*,application/pdf" capture="environment" onChange={(e) => setFile(e.target.files?.[0])} aria-label="Receipt" />
            <button className="btn-primary" onClick={upload} disabled={!file}>Upload receipt</button>
          </div>
        </div>
      )}
      {msg && <p>{msg}</p>}
    </div>
  );
}
