export function WhatsAppButton() {
  const n = process.env.NEXT_PUBLIC_WHATSAPP;
  if (!n) return null;
  return (
    <a href={`https://wa.me/${n}`} target="_blank" rel="noopener" aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2s-1 .3-3.4-.7a11.8 11.8 0 01-4.5-4 5.1 5.1 0 01-1.1-2.7 2.9 2.9 0 01.9-2.2.9.9 0 01.7-.3h.5c.2 0 .4 0 .6.5l.8 2a.6.6 0 010 .6l-.4.6-.4.5c-.1.2-.3.3-.1.6a8.6 8.6 0 001.6 2 7.9 7.9 0 002.3 1.4c.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3a2.3 2.3 0 01-.3 1.3z" /></svg>
    </a>
  );
}
