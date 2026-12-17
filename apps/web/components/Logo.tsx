/** Placeholder wide logo (badge + text) until the real Umrahbooking.pk logo file is added to /public. */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-white shadow-inner">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M4 9l8-4 8 4v10H4z" opacity=".9" /><path d="M4 11h16v2H4z" fill="#F3DE9A" /></svg>
      </span>
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>Umrahbooking<span className="text-brand">.pk</span></span>
    </span>
  );
}
