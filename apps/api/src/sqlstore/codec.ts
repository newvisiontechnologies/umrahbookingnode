import mongoose from 'mongoose';

/**
 * Documents are kept as plain JSON in MariaDB/MySQL. ObjectIds become their 24-character
 * hex strings (Mongoose turns them back into ObjectIds from the schema), dates stay Date
 * objects in memory and are written as {"$date": "..."} so they come back as dates.
 */
export function plain(v: unknown): unknown {
  if (v == null || typeof v !== 'object') return v;
  if (v instanceof Date || v instanceof RegExp) return v;
  const b = v as { _bsontype?: string; toHexString?: () => string; toBSON?: () => unknown };
  if (b._bsontype === 'ObjectId' || b._bsontype === 'ObjectID') return b.toHexString!();
  if (b._bsontype === 'Decimal128' || b._bsontype === 'Long' || b._bsontype === 'Double' || b._bsontype === 'Int32') return Number(String(v));
  if (Buffer.isBuffer(v)) return v.toString('base64');
  if (v instanceof Map) return Object.fromEntries([...v.entries()].map(([k, x]) => [k, plain(x)]));
  if (Array.isArray(v)) return v.map(plain);
  if (typeof b.toBSON === 'function') return plain(b.toBSON());
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = plain(x);
  return out;
}

export const encode = (doc: unknown) =>
  JSON.stringify(doc, function (this: Record<string, unknown>, key, value) {
    const raw = this[key];
    return raw instanceof Date ? { $date: raw.toISOString() } : value;
  });

export const decode = (s: string) =>
  JSON.parse(s, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) && typeof v.$date === 'string' && Object.keys(v).length === 1 ? new Date(v.$date) : v));

export const newId = () => new mongoose.Types.ObjectId().toHexString();
