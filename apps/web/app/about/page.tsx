import type { Metadata } from 'next';
import { tryApi, type SiteContent } from '@/lib/api';
export const metadata: Metadata = { title: 'About Us', description: "Hujjaj Umrah Booking (Private) Limited, Pakistan's 1st Umrah Portal." };
const ROWS = [
  ['Company name', 'Hujjaj Umrah Booking (Private) Limited'],
  ['Registration No.', '0212038'],
  ['Registered with', 'Government of Pakistan'],
  ['Tagline', "Pakistan's 1st Umrah Portal"],
  ['Mission', 'Where every Umrah pilgrim can easily see hotels and book packages that fit their budget'],
  ['CEO', 'Shahzad Baig, CEO of Hujjaj Umrah Booking (Private) Limited and New Vision Technologies'],
  ['Website by', 'New Vision Technologies'],
];
export default async function About() {
  const s = await tryApi<{ content?: SiteContent }>('/settings');
  const c = s?.content;
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">About Us</h1>
      {c?.aboutText && <p className="mt-4 max-w-3xl whitespace-pre-line text-ink/80">{c.aboutText}</p>}
      <div className="card mt-6 divide-y">{ROWS.map(([k, v]) => <div key={k} className="grid gap-1 p-4 sm:grid-cols-[200px_1fr]"><b className="text-navy">{k}</b><span>{v}</span></div>)}</div>
      {!!c?.licences.length && <><h2 className="mt-8 text-xl font-bold">Registrations and licences</h2><ul className="mt-2 list-disc pl-5">{c.licences.map((l) => <li key={l}>{l}</li>)}</ul></>}
      <p className="mt-6 text-ink/70">Pakistan has no separate licence for booking websites, so our company registration is shown here. Head office: Islamabad, with departures from every Pakistani airport.</p>
    </div>
  );
}
