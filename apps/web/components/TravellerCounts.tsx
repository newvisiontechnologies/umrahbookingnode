'use client';
export interface Counts { adults: number; childrenWithBed: number; childrenNoBed: number; infants: number }
export const ZERO: Counts = { adults: 2, childrenWithBed: 0, childrenNoBed: 0, infants: 0 };

const ROWS: [keyof Counts, string][] = [['adults', 'Adults'], ['childrenWithBed', 'Children (with bed)'], ['childrenNoBed', 'Children (no bed)'], ['infants', 'Infants']];

export function TravellerCounts({ value, onChange }: { value: Counts; onChange: (c: Counts) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {ROWS.map(([k, label]) => (
        <div key={k}>
          <span className="label">{label}</span>
          <div className="flex items-center rounded-xl border border-black/10">
            <button type="button" className="px-3 py-2 text-lg" onClick={() => onChange({ ...value, [k]: Math.max(k === 'adults' ? 1 : 0, value[k] - 1) })} aria-label={`Fewer ${label}`}>−</button>
            <span className="flex-1 text-center font-semibold">{value[k]}</span>
            <button type="button" className="px-3 py-2 text-lg" onClick={() => onChange({ ...value, [k]: value[k] + 1 })} aria-label={`More ${label}`}>+</button>
          </div>
        </div>
      ))}
    </div>
  );
}
