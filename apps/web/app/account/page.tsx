'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isLoggedIn, openFile, setToken } from '@/lib/api';
import { date, pkr } from '@/lib/format';

type Traveller = { _id: string; name: string; type: string; passportNo?: string; passportExpiry?: string; visaStatus: string; photo?: string };
type Booking = {
  _id: string; ref: string; type: string; status: string; totalPkr: number; paidPkr: number; balancePkr: number; minAdvancePkr: number; dueDate?: string; departDate?: string; holdUntil?: string;
  travellers: Traveller[]; counts?: Record<string, number>; items: { kind: string; label?: string; city?: string; nights?: number; checkIn?: string; checkOut?: string }[];
};
type Detail = { booking: Booking & { documents?: { _id: string; kind: string; name: string }[] }; payments: { _id: string; amountPkr: number; status: string; createdAt: string; rejectReason?: string }[]; voucher?: { no: string; issuedAt: string } | null; invoice?: { no: string } | null };
type Bank = { _id: string; bankName: string; accountTitle: string; accountNo: string; iban?: string };
type Me = { name: string; mobile: string; type: string };

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Waiting for approval', tone: 'bg-amber-100 text-amber-800' },
  accepted: { label: 'Accepted · please pay', tone: 'bg-blue-100 text-blue-800' },
  confirmed: { label: 'Confirmed', tone: 'bg-green-100 text-green-800' },
  voucher_issued: { label: 'Voucher issued', tone: 'bg-teal-100 text-teal-800' },
  completed: { label: 'Completed', tone: 'bg-gray-100 text-gray-700' },
  rejected: { label: 'Rejected', tone: 'bg-red-100 text-red-800' },
  cancelled: { label: 'Cancelled', tone: 'bg-gray-100 text-gray-700' },
  expired: { label: 'Expired', tone: 'bg-orange-100 text-orange-800' },
};
const VISA: Record<string, string> = { not_applied: 'Not applied', applied: 'Applied', issued: 'Issued', rejected: 'Rejected' };
const TABS = [['bookings', 'My Bookings'], ['vouchers', 'Final bookings'], ['hajj', 'Hajj'], ['profile', 'Profile']] as const;

export default function Account() {
  const router = useRouter();
  const [me, setMe] = useState<Me>();
  const [tab, setTab] = useState<string>('bookings');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [open, setOpen] = useState<string>();
  const [banks, setBanks] = useState<Bank[]>([]);

  const load = useCallback(async () => {
    const [m, b, s] = await Promise.all([api<{ user: Me }>('/auth/me'), api<{ bookings: Booking[] }>('/me/bookings'), api<{ bankAccounts: Bank[] }>('/settings')]);
    setMe(m.user); setBookings(b.bookings); setBanks(s.bankAccounts);
  }, []);

  useEffect(() => {
    if (!isLoggedIn()) { router.replace('/login?next=/account'); return; }
    const q = new URLSearchParams(location.search);
    setOpen(q.get('booking') ?? undefined);
    if (q.get('tab')) setTab(q.get('tab')!);
    load().catch(() => { setToken(null); router.replace('/login?next=/account'); });
  }, [load, router]);

  const tabs = me?.type === 'agent' ? [...TABS.slice(0, 2), ['ledger', 'Ledger'] as const, ...TABS.slice(3)] : TABS;
  return (
    <div className="container-x py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold">My Account</h1>{me && <p className="text-ink/60">{me.name} · {me.mobile}{me.type === 'agent' ? ' · B2B agent' : ''}</p>}</div>
        <button className="btn-outline text-sm" onClick={() => { setToken(null); router.push('/'); }}>Logout</button>
      </div>
      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip whitespace-nowrap ${tab === k ? 'chip-on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'bookings' && (
        <div className="mt-4 grid gap-3">
          {bookings.map((b) => {
            const s = STATUS[b.status];
            return (
              <div key={b._id} className="card p-4">
                <button className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(open === b._id ? undefined : b._id)} aria-expanded={open === b._id}>
                  <div><div className="font-semibold text-navy">{b.ref} · <span className="capitalize">{b.type === 'custom' ? 'Umrah package' : b.type}</span></div><div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink/60">{b.departDate ? date(b.departDate) : ''}<span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${s?.tone}`}>{s?.label ?? b.status}</span></div></div>
                  <div className="text-right"><b>{pkr(b.totalPkr)}</b><div className="text-xs text-ink/60">Balance {pkr(b.balancePkr)}</div></div>
                </button>
                {open === b._id && <BookingDetail id={b._id} banks={banks} onChange={load} />}
              </div>
            );
          })}
          {!bookings.length && <p className="text-ink/60">No bookings yet.</p>}
        </div>
      )}
      {tab === 'vouchers' && <Vouchers />}
      {tab === 'hajj' && <Hajj />}
      {tab === 'ledger' && <Ledger />}
      {tab === 'profile' && me && <Profile me={me} onChange={load} />}
    </div>
  );
}

function BookingDetail({ id, banks, onChange }: { id: string; banks: Bank[]; onChange: () => void }) {
  const [d, setD] = useState<Detail>();
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState<File>();
  const [msg, setMsg] = useState<string>();
  const [editing, setEditing] = useState(false);
  const reload = useCallback(() => api<Detail>(`/me/bookings/${id}`).then((r) => { setD(r); setAmount(String(Math.max(r.booking.minAdvancePkr - r.booking.paidPkr, 0) || r.booking.balancePkr)); }), [id]);
  useEffect(() => { reload().catch((e) => setMsg(e.message)); }, [reload]);
  if (!d) return <p className="mt-4 text-sm text-ink/60">Loading…</p>;
  const b = d.booking;
  const fail = (e: Error) => setMsg(e.message);
  const upload = async () => {
    if (!file) return;
    const fd = new FormData();
    fd.set('amountPkr', amount); fd.set('receipt', file);
    try { await api(`/me/bookings/${b._id}/payments`, { method: 'POST', body: fd }); setMsg('Receipt uploaded. Our team will verify it.'); setFile(undefined); reload(); onChange(); } catch (e) { fail(e as Error); }
  };
  const canPay = !['rejected', 'cancelled', 'expired', 'completed'].includes(b.status) && b.balancePkr > 0;
  const persons = (b.counts?.adults ?? 0) + (b.counts?.childrenWithBed ?? 0) + (b.counts?.childrenNoBed ?? 0) + (b.counts?.infants ?? 0);
  return (
    <div className="mt-4 space-y-5 border-t border-black/5 pt-4 text-sm">
      <ul className="space-y-1">{b.items.filter((i) => i.kind === 'hotel' || i.kind === 'ticket').map((i, k) => <li key={k}>{i.kind === 'hotel' ? `${i.city === 'makkah' ? 'Makkah' : 'Madinah'} · ${i.nights} nights · ${date(i.checkIn)} – ${date(i.checkOut)} · ` : 'Flight · '}<b>{i.label}</b></li>)}</ul>

      <section>
        <h3 className="font-bold text-navy">Downloads</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {d.voucher && <button className="btn-primary text-sm" onClick={() => openFile(`/me/bookings/${b._id}/voucher.pdf`).catch(fail)}>Voucher {d.voucher.no}</button>}
          {d.invoice && <button className="btn-outline text-sm" onClick={() => openFile(`/me/bookings/${b._id}/invoice.pdf`).catch(fail)}>Invoice</button>}
          {(b.documents ?? []).map((x) => <button key={x._id} className="btn-outline text-sm" onClick={() => openFile(`/me/bookings/${b._id}/documents/${x._id}`).catch(fail)}>{x.kind === 'visa' ? 'Visa' : x.kind === 'ticket' ? 'E-ticket' : x.name}</button>)}
          {d.payments.filter((p) => p.status === 'verified').map((p) => <button key={p._id} className="btn-outline text-sm" onClick={() => openFile(`/me/bookings/${b._id}/payments/${p._id}/receipt.pdf`).catch(fail)}>Receipt {pkr(p.amountPkr)}</button>)}
          {!d.voucher && !d.invoice && !b.documents?.length && <span className="text-ink/60">Your invoice appears when our team accepts the booking; visa, ticket and voucher follow.</span>}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between"><h3 className="font-bold text-navy">Travellers ({b.travellers.length} of {persons})</h3>{!['completed', 'cancelled', 'rejected', 'expired'].includes(b.status) && <button className="text-brand underline" onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Add passport details'}</button>}</div>
        {editing ? <Travellers booking={b} onSaved={() => { setEditing(false); reload(); }} /> : (
          <ul className="mt-2 divide-y divide-black/5 rounded-xl border border-black/5">
            {b.travellers.map((t) => <li key={t._id} className="flex flex-wrap justify-between gap-2 p-2"><span>{t.name} <span className="text-ink/50 capitalize">({t.type})</span></span><span className="text-ink/70">{t.passportNo ?? 'Passport to add'} · Visa: <b>{VISA[t.visaStatus] ?? t.visaStatus}</b></span></li>)}
            {!b.travellers.length && <li className="p-2 text-ink/60">Add each person's name and passport so we can apply for the visa.</li>}
          </ul>
        )}
      </section>

      {b.holdUntil && b.status === 'pending' && <p className="text-amber-700">Seats held until {new Date(b.holdUntil).toLocaleString('en-GB')}. Upload your receipt before then.</p>}
      <section className="rounded-xl bg-mist p-3">
        <div className="grid grid-cols-3 gap-2 text-center"><div><div className="text-xs text-ink/60">Total</div><b>{pkr(b.totalPkr)}</b></div><div><div className="text-xs text-ink/60">Paid</div><b>{pkr(b.paidPkr)}</b></div><div><div className="text-xs text-ink/60">Balance</div><b className="text-navy">{pkr(b.balancePkr)}</b></div></div>
        {b.dueDate && b.balancePkr > 0 && <p className="mt-2 text-center text-xs text-ink/60">Balance due by {date(b.dueDate)}</p>}
        {canPay && (
          <>
            <p className="mt-3">Pay {b.paidPkr < b.minAdvancePkr ? <>at least <b>{pkr(b.minAdvancePkr - b.paidPkr)}</b> to confirm</> : 'the balance'} by bank transfer:</p>
            <ul className="mt-2 space-y-1">{banks.map((k) => <li key={k._id}><b>{k.bankName}</b> · {k.accountTitle} · {k.accountNo}{k.iban ? ` · ${k.iban}` : ''}</li>)}</ul>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount paid" />
              <input className="input" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0])} aria-label="Receipt photo or PDF" />
              <button className="btn-primary" onClick={upload} disabled={!file}>Upload receipt</button>
            </div>
          </>
        )}
        {d.payments.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-black/10 pt-2">{d.payments.map((p) => <li key={p._id} className="flex justify-between"><span>{date(p.createdAt)} · {pkr(p.amountPkr)}</span><span className={p.status === 'verified' ? 'text-green-700' : p.status === 'rejected' ? 'text-red-700' : 'text-amber-700'}>{p.status === 'uploaded' ? 'Being checked' : p.status}{p.rejectReason ? ` · ${p.rejectReason}` : ''}</span></li>)}</ul>
        )}
      </section>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

function Travellers({ booking, onSaved }: { booking: Booking; onSaved: () => void }) {
  const c = booking.counts ?? {};
  const want = [...Array(c.adults ?? 0).fill('adult'), ...Array((c.childrenWithBed ?? 0) + (c.childrenNoBed ?? 0)).fill('child'), ...Array(c.infants ?? 0).fill('infant')];
  const [list, setList] = useState(want.map((type, i) => booking.travellers[i] ?? { name: '', type, passportNo: '', passportExpiry: '' }));
  const [msg, setMsg] = useState<string>();
  const set = (i: number, k: string, v: string) => setList(list.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const save = async () => {
    try { await api(`/me/bookings/${booking._id}/travellers`, { method: 'PUT', body: JSON.stringify({ travellers: list.filter((t) => t.name.trim()).map((t) => ({ name: t.name.trim(), type: t.type, passportNo: t.passportNo || undefined, passportExpiry: t.passportExpiry || undefined })) }) }); onSaved(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="mt-2 space-y-2">
      {list.map((t, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-black/5 p-2 sm:grid-cols-[2fr_1fr_1fr]">
          <input className="input" placeholder={`Name as in passport (${t.type})`} value={t.name} onChange={(e) => set(i, 'name', e.target.value)} aria-label={`Traveller ${i + 1} name`} />
          <input className="input" placeholder="Passport no." value={t.passportNo ?? ''} onChange={(e) => set(i, 'passportNo', e.target.value.toUpperCase())} aria-label={`Traveller ${i + 1} passport number`} />
          <input className="input" type="date" value={t.passportExpiry ?? ''} onChange={(e) => set(i, 'passportExpiry', e.target.value)} aria-label={`Traveller ${i + 1} passport expiry`} />
        </div>
      ))}
      <button className="btn-primary" onClick={save}>Save travellers</button>
      {msg && <p className="text-red-600">{msg}</p>}
    </div>
  );
}

function Vouchers() {
  const [list, setList] = useState<{ _id: string; no: string; issuedAt: string; booking: { _id: string; ref: string; departDate?: string; package?: { title: string } } }[]>();
  const [msg, setMsg] = useState<string>();
  useEffect(() => { api<{ vouchers: NonNullable<typeof list> }>('/me/vouchers').then((r) => setList(r.vouchers)).catch((e) => setMsg(e.message)); }, []);
  return (
    <div className="mt-4 grid gap-3">
      {list?.map((v) => (
        <div key={v._id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-semibold text-navy">{v.no}</div><div className="text-sm text-ink/60">{v.booking?.package?.title ?? v.booking?.ref} · departs {date(v.booking?.departDate)}</div></div>
          <button className="btn-primary" onClick={() => openFile(`/me/bookings/${v.booking._id}/voucher.pdf`).catch((e) => setMsg(e.message))}>Download voucher</button>
        </div>
      ))}
      {list && !list.length && <p className="text-ink/60">Your voucher appears here once your booking is confirmed and our team issues it.</p>}
      {msg && <p className="text-red-600">{msg}</p>}
    </div>
  );
}

function Hajj() {
  const [list, setList] = useState<{ _id: string; fullName: string; status: string; createdAt: string; ackCode?: string }[]>();
  useEffect(() => { api<{ registrations: NonNullable<typeof list> }>('/me/hajj').then((r) => setList(r.registrations)).catch(() => setList([])); }, []);
  const LABEL: Record<string, string> = { new: 'Received', contacted: 'We contacted you', documents_received: 'Documents received', confirmed: 'Confirmed', cancelled: 'Cancelled' };
  return (
    <div className="mt-4 grid gap-3">
      {list?.map((r) => (
        <div key={r._id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-semibold text-navy">Hajj 2028 · {r.fullName}</div><div className="text-sm text-ink/60">Sent {date(r.createdAt)} · <b>{LABEL[r.status] ?? r.status}</b></div></div>
          {r.ackCode && <button className="btn-outline text-sm" onClick={() => openFile(`/hajj/ack/${r.ackCode}.pdf`)}>Acknowledgement</button>}
        </div>
      ))}
      {list && !list.length && <p className="text-ink/60">No Hajj registration yet. <a className="text-brand underline" href="/hajj">Register for Hajj 2028</a></p>}
    </div>
  );
}

function Ledger() {
  const [l, setL] = useState<{ totalPkr: number; paidPkr: number; balancePkr: number; bookings: { _id: string; ref: string; status: string; totalPkr: number; paidPkr: number; createdAt: string }[] }>();
  useEffect(() => { api<NonNullable<typeof l>>('/me/ledger').then(setL).catch(() => {}); }, []);
  if (!l) return null;
  return (
    <div className="mt-4">
      <div className="grid grid-cols-3 gap-3">{[['Total', l.totalPkr], ['Paid', l.paidPkr], ['Balance', l.balancePkr]].map(([k, v]) => <div key={k} className="card p-4 text-center"><div className="text-xs text-ink/60">{k}</div><b className="text-lg text-navy">{pkr(v as number)}</b></div>)}</div>
      <div className="card mt-3 divide-y divide-black/5">{l.bookings.map((b) => <div key={b._id} className="flex justify-between p-3 text-sm"><span>{date(b.createdAt)} · <b>{b.ref}</b> · {STATUS[b.status]?.label ?? b.status}</span><span>{pkr(b.totalPkr)} · paid {pkr(b.paidPkr)}</span></div>)}</div>
      <p className="mt-2 text-xs text-ink/60">Agents pay in full before each booking is confirmed.</p>
    </div>
  );
}

function Profile({ me, onChange }: { me: Me; onChange: () => void }) {
  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<string>();
  const run = (fn: () => Promise<unknown>, ok: string) => fn().then(() => { setMsg(ok); onChange(); }).catch((e) => setMsg(e.message));
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <div className="card space-y-2 p-4"><h3 className="font-bold text-navy">Name and email</h3>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <input className="input" type="email" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
        <button className="btn-primary" onClick={() => run(() => api('/me/profile', { method: 'PATCH', body: JSON.stringify({ name, ...(email && { email }) }) }), 'Profile saved')}>Save</button>
      </div>
      <div className="card space-y-2 p-4"><h3 className="font-bold text-navy">Change mobile number</h3>
        <input className="input" inputMode="tel" placeholder="New mobile 03xx xxxxxxx" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-label="New mobile number" />
        {!sent ? <button className="btn-outline" disabled={mobile.length < 10} onClick={() => run(() => api('/auth/otp/request', { method: 'POST', body: JSON.stringify({ mobile }) }).then(() => setSent(true)), 'Code sent to the new number')}>Send code</button> : (
          <><input className="input" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Code" />
          <button className="btn-primary" onClick={() => run(() => api('/me/mobile', { method: 'POST', body: JSON.stringify({ mobile, code }) }), 'Mobile number changed')}>Confirm</button></>
        )}
      </div>
      <div className="card space-y-2 p-4"><h3 className="font-bold text-navy">Password</h3>
        <p className="text-xs text-ink/60">Customers log in with a code; a password is optional.</p>
        <input className="input" type="password" placeholder="New password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="New password" autoComplete="new-password" />
        <button className="btn-primary" disabled={pw.length < 8} onClick={() => run(() => api('/auth/password', { method: 'POST', body: JSON.stringify({ password: pw }) }), 'Password saved')}>Save password</button>
      </div>
      {msg && <p className="lg:col-span-3" role="status">{msg}</p>}
    </div>
  );
}
