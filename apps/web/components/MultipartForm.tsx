'use client';
import { useState } from 'react';
import { api, API_URL } from '@/lib/api';

export type Field = { name: string; label: string; type?: string; required?: boolean; options?: [string, string][]; accept?: string; span?: boolean };

/** A simple form that posts every field (files included) to the API. */
export function MultipartForm({ path, fields, submit, done, link }: { path: string; fields: Field[]; submit: string; done: string; link?: { key: string; label: string } }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<Record<string, string>>({});
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setState('busy'); setError(undefined);
    const fd = new FormData(e.currentTarget);
    for (const [k, v] of [...fd.entries()]) if (v === '' || (v instanceof File && !v.size)) fd.delete(k);
    try { setResult(await api<Record<string, string>>(path, { method: 'POST', body: fd })); setState('done'); }
    catch (err) { setError((err as Error).message); setState('idle'); }
  };
  if (state === 'done') return <div className="card mt-6 bg-brand/5 p-6 text-navy"><p>{done}</p>{link && result[link.key] && <a className="btn-primary mt-4 inline-block" href={API_URL.replace(/\/v1$/, '') + result[link.key]} target="_blank" rel="noopener">{link.label}</a>}</div>;
  return (
    <form onSubmit={onSubmit} className="card mt-6 grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
      {fields.map((f) => (
        <label key={f.name} className={f.span ? 'sm:col-span-2' : ''}><span className="label">{f.label}{f.required && ' *'}</span>
          {f.options ? (
            <select name={f.name} className="input" required={f.required}><option value="">Choose</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          ) : f.type === 'textarea' ? <textarea name={f.name} className="input" rows={3} required={f.required} /> : (
            <input name={f.name} type={f.type ?? 'text'} className="input" required={f.required} accept={f.accept} />
          )}
        </label>
      ))}
      {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <button className="btn-primary py-3 sm:col-span-2" disabled={state === 'busy'}>{submit}</button>
    </form>
  );
}
