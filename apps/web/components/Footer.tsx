import Link from 'next/link';
import { Logo } from './Logo';
import { MENU } from '@/lib/menu';

export function Footer() {
  return (
    <footer className="mt-16 bg-navy text-white/80">
      <div className="container-x grid gap-8 py-12 sm:grid-cols-3">
        <div>
          <Logo light />
          <p className="mt-3 text-sm">Pakistan&apos;s 1st Umrah Portal. Hujjaj Umrah Booking (Private) Limited, Registration No. 0212038, registered with the Government of Pakistan.</p>
        </div>
        <div>
          <h3 className="mb-3 font-semibold text-gold">Pages</h3>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {MENU.map((m) => <li key={m.href}><Link href={m.href} className="hover:text-white">{m.label}</Link></li>)}
          </ul>
        </div>
        <div className="text-sm">
          <h3 className="mb-3 font-semibold text-gold">Head office</h3>
          <p>Islamabad, Pakistan. Departures from every Pakistani airport.</p>
          <p className="mt-2"><Link href="/contact" className="underline">Contact us</Link></p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs">© {new Date().getFullYear()} Hujjaj Umrah Booking (Pvt) Ltd · Website by New Vision Technologies</div>
    </footer>
  );
}
