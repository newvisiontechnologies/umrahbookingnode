import { Schema } from 'mongoose';

/** Customer price, default agent price, and any other agent price level (by level id). */
export const tieredPriceSchema = new Schema(
  {
    customer: { type: Number, required: true, min: 0 },
    agent: { type: Number, required: true, min: 0 },
    levels: { type: Map, of: Number, default: undefined },
  },
  { _id: false },
);

export const seoSchema = new Schema(
  {
    metaTitle: String,
    metaDescription: String,
    focusKeyword: String,
    ogImage: String,
  },
  { _id: false },
);

export const photoSchema = new Schema({ url: { type: String, required: true }, alt: String }, { _id: false });

/** Lean shape of a tiered price, with levels as a plain object. */
export interface TieredPriceDoc {
  customer: number;
  agent: number;
  levels?: Map<string, number> | Record<string, number> | null;
}

export function toTiered(p: TieredPriceDoc) {
  const levels = p.levels instanceof Map ? Object.fromEntries(p.levels) : p.levels;
  return { customer: p.customer, agent: p.agent, levels: levels ?? undefined };
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}
