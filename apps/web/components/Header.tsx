'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Logo } from './Logo';
import { MENU } from '@/lib/menu';



export function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-white/95 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" aria-label="Umrahbooking.pk home"><Logo /></Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {MENU.slice(1).map((m) => (
            <Link key={m.href} href={m.href} className="rounded-lg px-2.5 py-2 text-sm font-medium text-ink/80 hover:bg-mist hover:text-brand">{m.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/account" className="btn-primary hidden py-2 text-sm sm:inline-flex">My Account</Link>
          <button className="rounded-lg p-2 lg:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-black/5 bg-white lg:hidden">
          <div className="container-x grid gap-1 py-3">
            {MENU.map((m) => (
              <Link key={m.href} href={m.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 font-medium hover:bg-mist">{m.label}</Link>
            ))}
            <Link href="/account" onClick={() => setOpen(false)} className="btn-primary mt-2">My Account</Link>
          </div>
        </nav>
      )}
    </header>
  );
}
