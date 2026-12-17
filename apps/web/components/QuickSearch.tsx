'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AIRPORTS } from '@/lib/menu';



export function QuickSearch() {
  const r = useRouter();
  const [city, setCity] = useState('');
  const [month, setMonth] = useState('');
  const [days, setDays] = useState('');
  const go = () => {
    const q = new URLSearchParams();
    if (city) q.set('city', city);
    if (month) q.set('month', month);
    if (days) q.set('days', days);
    r.push(`/umrah-packages?${q}`);
  };
  return (
    <div className="mt-8 grid gap-3 rounded-2xl bg-white p-4 text-ink shadow-xl sm:grid-cols-4">
      <label><span className="label">Departure city</span>
        <select className="input" value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">Any airport</option>{AIRPORTS.map(([c, n]) => <option key={c} value={c}>{n} ({c})</option>)}
        </select></label>
      <label><span className="label">Month</span><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
      <label><span className="label">Duration</span>
        <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="">Any</option><option value="15">15 days</option><option value="21">21 days</option><option value="28">28 days</option>
        </select></label>
      <button className="btn-primary self-end py-3" onClick={go}>Search packages</button>
    </div>
  );
}
