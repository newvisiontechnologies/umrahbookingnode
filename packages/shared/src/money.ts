/**
 * Money helpers. Calculations keep full precision; rounding happens only for
 * display and on the final PKR total (spec: Hotel rate entry, Pricing rules).
 */

/** Remove floating point noise (e.g. 72500.00000000001) before rounding. */
export function clean(value: number, decimals = 6): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Round a PKR amount up to the nearest step (default 100). */
export function roundUpPkr(value: number, step = 100): number {
  if (step <= 0) return clean(value, 2);
  return Math.ceil(clean(value) / step) * step;
}

export function sarToPkr(sar: number, rate: number): number {
  return sar * rate;
}

export function formatSar(value: number): string {
  const v = clean(value, 2);
  return `SAR ${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPkr(value: number): string {
  return `PKR ${Math.round(value).toLocaleString('en-US')}`;
}
