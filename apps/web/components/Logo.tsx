/** Wide logo for the header: round Umrahbooking.pk badge + wordmark. */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <img src="/logo-96.png" alt="" width={44} height={44} className="h-11 w-11" />
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>Umrahbooking<span className={light ? 'text-gold' : 'text-brand'}>.pk</span></span>
    </span>
  );
}
