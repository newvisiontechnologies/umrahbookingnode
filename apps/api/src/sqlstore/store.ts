import type { Pool, PoolConnection } from 'mysql2/promise';
import { Aggregator, Query, update as applyUpdate } from 'mingo';
import { decode, encode, newId, plain } from './codec.js';
import type { SqlSession, Undo } from './session.js';

type Doc = Record<string, unknown> & { _id: string };
type Filter = Record<string, unknown>;
type IndexSpec = { name: string; key: Record<string, number>; unique?: boolean; sparse?: boolean };
type Cache = { version: number; docs: Map<string, Doc> };

const ident = (name: string) => '`c_' + name.replace(/[^\w]/g, '_') + '`';
const clone = <T>(v: T): T => structuredClone(v);

/** A MongoDB duplicate-key error, so the API answers 409 the same way it does on MongoDB. */
function duplicate(index: IndexSpec, doc: Doc) {
  const keyValue = Object.fromEntries(Object.keys(index.key).map((k) => [k, get(doc, k)]));
  return Object.assign(new Error(`E11000 duplicate key error index: ${index.name} dup key: ${JSON.stringify(keyValue)}`), { name: 'MongoServerError', code: 11000, keyPattern: index.key, keyValue });
}

function get(doc: unknown, path: string): unknown {
  let v: unknown = doc;
  for (const p of path.split('.')) v = v == null ? undefined : (v as Record<string, unknown>)[p];
  return v;
}

/** Equality fields of a filter, used as the start of an upserted document. */
function seed(filter: Filter): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(filter)) {
    if (k.startsWith('$')) continue;
    if (v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof RegExp) && !Array.isArray(v) && Object.keys(v).some((x) => x.startsWith('$'))) {
      if ('$eq' in v) setPath(out, k, (v as { $eq: unknown }).$eq);
      continue;
    }
    setPath(out, k, v);
  }
  return out;
}
function setPath(o: Record<string, unknown>, path: string, v: unknown) {
  const parts = path.split('.');
  let cur = o;
  for (const p of parts.slice(0, -1)) cur = (cur[p] ??= {}) as Record<string, unknown>;
  cur[parts.at(-1)!] = v;
}

/**
 * Collections stored in MariaDB/MySQL: one table per collection, one JSON document per row.
 * Queries, updates and aggregations run with the same operators as MongoDB (via mingo) on a
 * cached copy of the table; every write locks the collection's row in `_collections`, so two
 * server processes never overwrite each other and a seat is never sold twice.
 */
export class SqlStore {
  private cache = new Map<string, Cache>();
  private indexes = new Map<string, IndexSpec[]>();
  constructor(readonly pool: Pool) {}

  async init() {
    await this.pool.query('CREATE TABLE IF NOT EXISTS `_collections` (name VARCHAR(100) PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, indexes LONGTEXT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  }

  async ensure(name: string) {
    if (this.indexes.has(name)) return;
    await this.pool.query(`CREATE TABLE IF NOT EXISTS ${ident(name)} (_id VARCHAR(64) PRIMARY KEY, doc LONGTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await this.pool.query('INSERT IGNORE INTO `_collections` (name, version, indexes) VALUES (?, 0, ?)', [name, '[]']);
    const [rows] = await this.pool.query('SELECT indexes FROM `_collections` WHERE name = ?', [name]);
    this.indexes.set(name, JSON.parse((rows as { indexes: string }[])[0]?.indexes || '[]'));
  }

  async listCollections() {
    const [rows] = await this.pool.query('SELECT name FROM `_collections`');
    return (rows as { name: string }[]).map((r) => r.name);
  }

  async drop(name: string) {
    await this.pool.query(`DROP TABLE IF EXISTS ${ident(name)}`);
    await this.pool.query('DELETE FROM `_collections` WHERE name = ?', [name]);
    this.cache.delete(name);
    this.indexes.delete(name);
  }

  // ------------------------------------------------------------------ reading

  private async load(name: string, conn?: PoolConnection): Promise<Cache> {
    await this.ensure(name);
    const c = conn ?? this.pool;
    const [v] = await c.query('SELECT version FROM `_collections` WHERE name = ?', [name]);
    const version = Number((v as { version: number }[])[0]?.version ?? 0);
    const hit = this.cache.get(name);
    if (hit && hit.version === version) return hit;
    const [rows] = await c.query(`SELECT _id, doc FROM ${ident(name)}`);
    const docs = new Map((rows as { _id: string; doc: string }[]).map((r) => [r._id, decode(r.doc) as Doc]));
    const fresh = { version, docs };
    if (!hit || hit.version <= version) this.cache.set(name, fresh);
    return fresh;
  }

  async find(name: string, filter: Filter = {}, opts: { projection?: Record<string, unknown>; sort?: unknown; skip?: number; limit?: number } = {}): Promise<Doc[]> {
    const { docs } = await this.load(name);
    const f = plain(filter) as Filter;
    let list: Doc[];
    if (typeof f._id === 'string' && Object.keys(f).length === 1) list = docs.has(f._id) ? [docs.get(f._id)!] : [];
    else {
      const sort = normSort(opts.sort);
      const cursor = new Query(f).find([...docs.values()], opts.projection && Object.keys(opts.projection).length ? (plain(opts.projection) as Record<string, unknown>) : undefined);
      if (sort) cursor.sort(sort);
      if (opts.skip) cursor.skip(opts.skip);
      if (opts.limit) cursor.limit(opts.limit);
      return clone(cursor.all() as Doc[]);
    }
    if (opts.projection && Object.keys(opts.projection).length) return clone(new Query({}).find(list, plain(opts.projection) as Record<string, unknown>).all() as Doc[]);
    return clone(list);
  }

  async aggregate(name: string, pipeline: Record<string, unknown>[]) {
    const { docs } = await this.load(name);
    const resolve = (other: string) => [...(this.cache.get(other)?.docs.values() ?? [])];
    // $lookup reads other collections from the cache: load them first.
    for (const st of pipeline) if (st.$lookup) await this.load((st.$lookup as { from: string }).from);
    return clone(new Aggregator(plain(pipeline) as Record<string, unknown>[], { collectionResolver: resolve }).run([...docs.values()]) as Record<string, unknown>[]);
  }

  // ------------------------------------------------------------------ writing

  /** Run a change with the collection locked; `fn` returns the rows to write and to delete. */
  private async write<T>(name: string, session: SqlSession | undefined, fn: (docs: Map<string, Doc>) => { put?: Doc[]; del?: string[]; result: T }): Promise<T> {
    await this.ensure(name);
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('SELECT version FROM `_collections` WHERE name = ? FOR UPDATE', [name]);
      const cur = await this.load(name, conn);
      const working = new Map(cur.docs);
      const { put = [], del = [], result } = fn(working);
      const undo: Undo[] = [];
      for (const d of put) {
        this.checkUnique(name, d, working);
        undo.push({ table: name, id: d._id, before: cur.docs.get(d._id) ?? null });
        await conn.query(`INSERT INTO ${ident(name)} (_id, doc) VALUES (?, ?) ON DUPLICATE KEY UPDATE doc = VALUES(doc)`, [d._id, encode(d)]);
        working.set(d._id, d);
      }
      for (const id of del) {
        undo.push({ table: name, id, before: cur.docs.get(id) ?? null });
        await conn.query(`DELETE FROM ${ident(name)} WHERE _id = ?`, [id]);
        working.delete(id);
      }
      if (put.length || del.length) await conn.query('UPDATE `_collections` SET version = version + 1 WHERE name = ?', [name]);
      await conn.commit();
      if (put.length || del.length) {
        const [v] = await conn.query('SELECT version FROM `_collections` WHERE name = ?', [name]);
        const version = Number((v as { version: number }[])[0]!.version);
        const hit = this.cache.get(name);
        if (!hit || hit.version < version) this.cache.set(name, { version, docs: working });
        for (const u of undo) session?.record(u);
      }
      return result;
    } catch (e) {
      await conn.rollback().catch(() => {});
      throw e;
    } finally {
      conn.release();
    }
  }

  private checkUnique(name: string, doc: Doc, docs: Map<string, Doc>) {
    for (const ix of this.indexes.get(name) ?? []) {
      if (!ix.unique) continue;
      const keys = Object.keys(ix.key);
      const mine = keys.map((k) => get(doc, k));
      if (ix.sparse && mine.every((v) => v === undefined)) continue;
      const sig = JSON.stringify(mine.map((v) => v ?? null));
      for (const other of docs.values()) {
        if (other._id === doc._id) continue;
        const theirs = keys.map((k) => get(other, k));
        if (ix.sparse && theirs.every((v) => v === undefined)) continue;
        if (JSON.stringify(theirs.map((v) => v ?? null)) === sig) throw duplicate(ix, doc);
      }
    }
  }

  async insert(name: string, input: Record<string, unknown>[], session?: SqlSession) {
    const docs = input.map((d) => {
      const p = plain(d) as Doc;
      if (p._id == null) p._id = newId();
      return p;
    });
    return this.write(name, session, (all) => {
      for (const d of docs) if (all.has(d._id)) throw duplicate({ name: '_id_', key: { _id: 1 }, unique: true }, d);
      return { put: docs, result: docs.map((d) => d._id) };
    });
  }

  /** updateOne / updateMany / findOneAndUpdate / replace. */
  async update(name: string, filter: Filter, change: Record<string, unknown>, opts: { multi?: boolean; upsert?: boolean; replace?: boolean; sort?: unknown; arrayFilters?: Record<string, unknown>[]; session?: SqlSession }) {
    const f = plain(filter) as Filter;
    const u = plain(change) as Record<string, unknown>;
    return this.write(name, opts.session, (all) => {
      let matched = [...all.values()].filter((d) => new Query(f).test(d));
      const sort = normSort(opts.sort);
      if (sort && matched.length > 1) matched = new Query({}).find(matched).sort(sort).all() as Doc[];
      if (!opts.multi) matched = matched.slice(0, 1);
      const put: Doc[] = [];
      const before: Doc[] = [];
      let upserted: Doc | undefined;
      for (const d of matched) {
        const next = clone(d);
        if (opts.replace) {
          const r = { ...(u as Doc), _id: d._id };
          put.push(r);
        } else {
          const { $setOnInsert: _ignored, ...mods } = u;
          const changed = applyUpdate(next, mods as never, opts.arrayFilters, f as never);
          if (changed.length) put.push(next);
        }
        before.push(d);
      }
      if (!matched.length && opts.upsert) {
        const base = { ...seed(f) } as Doc;
        if (opts.replace) Object.assign(base, u);
        else {
          const { $setOnInsert, ...mods } = u;
          applyUpdate(base, mods as never, opts.arrayFilters);
          if ($setOnInsert) applyUpdate(base, { $set: $setOnInsert } as never);
        }
        if (base._id == null) base._id = newId();
        upserted = base;
        put.push(base);
      }
      return { put, result: { matched, before, after: put, upserted } };
    });
  }

  async remove(name: string, filter: Filter, opts: { multi?: boolean; sort?: unknown; session?: SqlSession }) {
    const f = plain(filter) as Filter;
    return this.write(name, opts.session, (all) => {
      let matched = [...all.values()].filter((d) => new Query(f).test(d));
      const sort = normSort(opts.sort);
      if (sort && matched.length > 1) matched = new Query({}).find(matched).sort(sort).all() as Doc[];
      if (!opts.multi) matched = matched.slice(0, 1);
      return { del: matched.map((d) => d._id), result: clone(matched) };
    });
  }

  /** Put documents back as they were before an aborted transaction. */
  async restore(log: Undo[]) {
    for (const u of log) {
      await this.write(u.table, undefined, () => (u.before ? { put: [u.before as Doc], result: null } : { del: [u.id], result: null }));
    }
  }

  // ------------------------------------------------------------------ indexes

  getIndexes(name: string) { return [{ name: '_id_', key: { _id: 1 } }, ...(this.indexes.get(name) ?? [])]; }

  async createIndex(name: string, key: Record<string, number>, opts: { name?: string; unique?: boolean; sparse?: boolean } = {}) {
    await this.ensure(name);
    const ixName = opts.name ?? Object.entries(key).map(([k, v]) => `${k}_${v}`).join('_');
    const list = (this.indexes.get(name) ?? []).filter((i) => i.name !== ixName);
    list.push({ name: ixName, key, unique: !!opts.unique, sparse: !!opts.sparse });
    this.indexes.set(name, list);
    await this.pool.query('UPDATE `_collections` SET indexes = ? WHERE name = ?', [JSON.stringify(list), name]);
    return ixName;
  }

  async dropIndex(name: string, ixName: string) {
    const list = (this.indexes.get(name) ?? []).filter((i) => i.name !== ixName);
    this.indexes.set(name, list);
    await this.pool.query('UPDATE `_collections` SET indexes = ? WHERE name = ?', [JSON.stringify(list), name]);
  }
}

function normSort(s: unknown): Record<string, 1 | -1> | undefined {
  if (!s) return undefined;
  if (Array.isArray(s)) return Object.fromEntries((Array.isArray(s[0]) ? s : [s]).map(([k, v]: [string, unknown]) => [k, v === -1 || v === 'desc' || v === 'descending' ? -1 : 1]));
  if (s instanceof Map) return Object.fromEntries([...s.entries()].map(([k, v]) => [k, v === -1 || v === 'desc' ? -1 : 1]));
  const o = s as Record<string, unknown>;
  return Object.keys(o).length ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === -1 || v === 'desc' || v === 'descending' ? -1 : 1])) : undefined;
}
