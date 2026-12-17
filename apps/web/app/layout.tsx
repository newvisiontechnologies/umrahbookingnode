import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { WhatsAppButton } from '@/components/WhatsAppButton';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: "Umrahbooking.pk | Pakistan's 1st Umrah Portal", template: '%s | Umrahbooking.pk' },
  description: 'Umrah packages, Makkah and Madinah hotels and group tickets from every Pakistani airport. Prices in PKR, pay by bank transfer.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = { themeColor: '#1FA055', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <WhatsAppButton />
      </body>
    </html>
  );
}
