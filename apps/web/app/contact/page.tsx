import type { Metadata } from 'next';
import { tryApi } from '@/lib/api';
export const metadata: Metadata = { title: 'Contact' };
type S = { contact?: { phone?: string; whatsapp?: string; email?: string; address?: string; officeHours?: string } };
export default async function Contact() {
  const s = await tryApi<S>('/settings');
  const c = s?.contact ?? {};
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Contact</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="card space-y-2 p-5">
          {c.phone && <p><b>Phone:</b> <a href={`tel:${c.phone}`}>{c.phone}</a></p>}
          {c.whatsapp && <p><b>WhatsApp:</b> <a href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`}>{c.whatsapp}</a></p>}
          {c.email && <p><b>Email:</b> <a href={`mailto:${c.email}`}>{c.email}</a></p>}
          <p><b>Office:</b> {c.address ?? 'Islamabad, Pakistan'}</p>
          {c.officeHours && <p><b>Hours:</b> {c.officeHours}</p>}
        </div>
        <iframe title="Office map" className="card h-64 w-full" loading="lazy" src={`https://www.google.com/maps?q=${encodeURIComponent(c.address ?? 'Islamabad')}&output=embed`} />
      </div>
    </div>
  );
}
