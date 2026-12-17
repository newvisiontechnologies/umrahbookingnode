import type { Metadata } from 'next';
import { Calculator } from '@/components/Calculator';
export const metadata: Metadata = { title: 'Umrah Calculator', description: 'Build your own Umrah package: pick a ticket, hotels and nights, and see the price per person instantly.' };
export default function Page() {
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Umrah Calculator</h1>
      <p className="mt-1 text-ink/70">Build your own package and see the price for Sharing, Quad, Triple and Double.</p>
      <Calculator />
    </div>
  );
}
