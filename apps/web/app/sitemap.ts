import type { MetadataRoute } from 'next';
import { tryApi } from '@/lib/api';
import type { Hotel, Package } from '@/lib/types';

/** Hotel and package pages are added to sitemap.xml automatically. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const [h, p] = await Promise.all([tryApi<{ hotels: Hotel[] }>('/hotels'), tryApi<{ packages: Package[] }>('/packages')]);
  const fixed = ['', '/about', '/umrah-packages', '/hotels', '/tickets', '/hajj', '/b2b', '/umrah-calculator', '/contact'];
  return [
    ...fixed.map((u) => ({ url: `${base}${u}` })),
    ...(h?.hotels ?? []).map((x) => ({ url: `${base}/hotels/${x.city}/${x.slug}` })),
    ...(p?.packages ?? []).map((x) => ({ url: `${base}/umrah-packages/${x.slug}` })),
  ];
}
