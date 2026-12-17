'use client';
import type { RateCard } from '@/lib/types';
import { pkr } from '@/lib/format';

export function RateCards({ cards, onPick, picked }: { cards?: RateCard[]; onPick?: (k: string) => void; picked?: string }) {
  if (!cards?.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((c) => (
        <button key={c.key} type="button" onClick={() => onPick?.(c.key)} disabled={!onPick}
          className={`rounded-2xl border p-4 text-left transition ${picked === c.key ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-black/5 bg-white'} ${onPick ? 'hover:border-brand' : 'cursor-default'}`}>
          <div className="rounded-lg bg-navy px-2 py-1 text-center text-sm font-semibold text-white">{c.label}</div>
          <div className="mt-3 text-center text-lg font-bold text-navy">{pkr(c.pricePkr)}</div>
          <div className="text-center text-xs text-ink/50">per person</div>
        </button>
      ))}
    </div>
  );
}

