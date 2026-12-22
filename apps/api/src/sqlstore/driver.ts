import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';
import { createPool } from 'mysql2/promise';
import { SqlStore } from './store.js';
import { SqlSession } from './session.js';

type Opts = Record<string, unknown> & { session?: SqlSession };

/** The part of the MongoDB driver's cursor that Mongoose uses. */
class ArrayCursor<T> {
  private i = 0;
  private rows?: T[];
  constructor(private run: () => Promise<T[]>) {}
  private async all() { return (this.rows ??= await this.run()); }
  async toArray() { return (await this.all()).slice(this.i); }
  async next() { const r = await this.all(); return this.i < r.length ? r[this.i++]! : null; }
  async hasNext() { return this.i < (await this.all()).length; }
  async close() {}
  batchSize() { return this; }
  async *[Symbol.asyncIterator]() { let d; while ((d = await this.next()) != null) yield d; }
}

/** Implements the MongoDB Collection methods Mongoose calls, on top of SqlStore. */
class SqlCollection {
  constructor(private store: SqlStore, readonly collectionName: string) {}
  get namespace() { return this.collectionName; }

  find(filter: Record<string, unknown> = {}, o: Opts = {}) {
    return new ArrayCursor(() => this.store.find(this.collectionName, filter, o as never));
  }
  async findOne(filter: Record<string, unknown> = {}, o: Opts = {}) {
    return (await this.store.find(this.collectionName, filter, { ...o, limit: 1 } as never))[0] ?? null;
  }
  async countDocuments(filter: Record<string, unknown> = {}) { return (await this.store.find(this.collectionName, filter)).length; }
  async estimatedDocumentCount() { return (await this.store.find(this.collectionName, {})).length; }
  async distinct(key: string, filter: Record<string, unknown> = {}) {
    const seen = new Map<string, unknown>();
    for (const d of await this.store.find(this.collectionName, filter)) {
      let v: unknown = d;
      for (const p of key.split('.')) v = Array.isArray(v) ? v.map((x) => x?.[p]) : (v as Record<string, unknown> | undefined)?.[p];
      for (const x of Array.isArray(v) ? v.flat() : [v]) if (x !== undefined) seen.set(JSON.stringify(x), x);
    }
    return [...seen.values()];
  }
  aggregate(pipeline: Record<string, unknown>[] = []) {
    return new ArrayCursor(() => this.store.aggregate(this.collectionName, pipeline));
  }

  async insertOne(doc: Record<string, unknown>, o: Opts = {}) {
    const [id] = await this.store.insert(this.collectionName, [doc], o.session);
    return { acknowledged: true, insertedId: id };
  }
  async insertMany(docs: Record<string, unknown>[], o: Opts = {}) {
    const ids = await this.store.insert(this.collectionName, docs, o.session);
    return { acknowledged: true, insertedCount: ids.length, insertedIds: Object.fromEntries(ids.map((id, i) => [i, id])) };
  }

  private async upd(filter: Record<string, unknown>, update: Record<string, unknown>, o: Opts, multi: boolean, replace = false) {
    const r = await this.store.update(this.collectionName, filter, update, { multi, replace, upsert: !!o.upsert, arrayFilters: o.arrayFilters as never, session: o.session });
    return { acknowledged: true, matchedCount: r.matched.length, modifiedCount: r.after.length - (r.upserted ? 1 : 0), upsertedCount: r.upserted ? 1 : 0, upsertedId: r.upserted?._id ?? null };
  }
  updateOne(f: Record<string, unknown>, u: Record<string, unknown>, o: Opts = {}) { return this.upd(f, u, o, false); }
  updateMany(f: Record<string, unknown>, u: Record<string, unknown>, o: Opts = {}) { return this.upd(f, u, o, true); }
  replaceOne(f: Record<string, unknown>, u: Record<string, unknown>, o: Opts = {}) { return this.upd(f, u, o, false, true); }

  private async modify(filter: Record<string, unknown>, update: Record<string, unknown>, o: Opts, replace: boolean) {
    const r = await this.store.update(this.collectionName, filter, update, { replace, upsert: !!o.upsert, sort: o.sort, arrayFilters: o.arrayFilters as never, session: o.session });
    const before = r.before[0] ?? null;
    const after = r.upserted ?? r.after[0] ?? before;
    let value = o.returnDocument === 'after' || o.returnOriginal === false ? after : before;
    if (value && o.projection && Object.keys(o.projection as object).length) value = (await this.store.find(this.collectionName, { _id: value._id }, { projection: o.projection as never }))[0] ?? null;
    if (!o.includeResultMetadata) return value;
    return { value, ok: 1, lastErrorObject: { n: r.matched.length || (r.upserted ? 1 : 0), updatedExisting: r.matched.length > 0, ...(r.upserted && { upserted: r.upserted._id }) } };
  }
  findOneAndUpdate(f: Record<string, unknown>, u: Record<string, unknown>, o: Opts = {}) { return this.modify(f, u, o, false); }
  findOneAndReplace(f: Record<string, unknown>, u: Record<string, unknown>, o: Opts = {}) { return this.modify(f, u, o, true); }
  async findOneAndDelete(f: Record<string, unknown>, o: Opts = {}) {
    const [value] = await this.store.remove(this.collectionName, f, { sort: o.sort, session: o.session });
    return o.includeResultMetadata ? { value: value ?? null, ok: 1, lastErrorObject: { n: value ? 1 : 0 } } : value ?? null;
  }
  async deleteOne(f: Record<string, unknown> = {}, o: Opts = {}) { return { acknowledged: true, deletedCount: (await this.store.remove(this.collectionName, f, { session: o.session })).length }; }
  async deleteMany(f: Record<string, unknown> = {}, o: Opts = {}) { return { acknowledged: true, deletedCount: (await this.store.remove(this.collectionName, f, { multi: true, session: o.session })).length }; }

  async bulkWrite(ops: Record<string, Record<string, unknown>>[], o: Opts = {}) {
    let inserted = 0, matched = 0, modified = 0, deleted = 0, upserted = 0;
    for (const op of ops) {
      const [kind, a] = Object.entries(op)[0]! as [string, Record<string, unknown>];
      const opt = { ...o, upsert: a.upsert, arrayFilters: a.arrayFilters };
      if (kind === 'insertOne') { await this.insertOne(a.document as never, o); inserted++; }
      else if (kind === 'updateOne' || kind === 'updateMany' || kind === 'replaceOne') {
        const r = kind === 'replaceOne' ? await this.replaceOne(a.filter as never, a.replacement as never, opt) : await this.upd(a.filter as never, a.update as never, opt, kind === 'updateMany');
        matched += r.matchedCount; modified += r.modifiedCount; upserted += r.upsertedCount;
      } else if (kind === 'deleteOne' || kind === 'deleteMany') deleted += (await (kind === 'deleteOne' ? this.deleteOne : this.deleteMany).call(this, a.filter as never, o)).deletedCount;
    }
    return { acknowledged: true, insertedCount: inserted, matchedCount: matched, modifiedCount: modified, deletedCount: deleted, upsertedCount: upserted, insertedIds: {}, upsertedIds: {} };
  }

  async createIndex(key: Record<string, number> | string, o: Record<string, unknown> = {}) {
    const k = typeof key === 'string' ? { [key]: 1 } : key;
    return this.store.createIndex(this.collectionName, k, o as never);
  }
  async createIndexes(specs: { key: Record<string, number>; name?: string; unique?: boolean; sparse?: boolean }[]) {
    return Promise.all(specs.map((s) => this.store.createIndex(this.collectionName, s.key, s)));
  }
  listIndexes() { return new ArrayCursor(async () => { await this.store.ensure(this.collectionName); return this.store.getIndexes(this.collectionName); }); }
  async indexes() { return this.listIndexes().toArray(); }
  async indexInformation() { return Object.fromEntries((await this.indexes()).map((i) => [i.name, Object.entries(i.key)])); }
  async dropIndex(name: string) { await this.store.dropIndex(this.collectionName, name); return { ok: 1 }; }
  async dropIndexes() { for (const i of this.store.getIndexes(this.collectionName)) if (i.name !== '_id_') await this.store.dropIndex(this.collectionName, i.name); return true; }
  async drop() { await this.store.drop(this.collectionName); return true; }
}

class SqlDb {
  constructor(private store: SqlStore, readonly databaseName: string) {}
  collection(name: string) { return new SqlCollection(this.store, name); }
  async createCollection(name: string) { await this.store.ensure(name); return this.collection(name); }
  listCollections() { return new ArrayCursor(async () => (await this.store.listCollections()).map((name) => ({ name, type: 'collection' }))); }
  async dropCollection(name: string) { await this.store.drop(name); return true; }
  async dropDatabase() { for (const n of await this.store.listCollections()) await this.store.drop(n); return true; }
  async command(cmd: Record<string, unknown>) { return { ok: 1, ...(cmd.ping ? {} : {}) }; }
  admin() { return { command: async () => ({ ok: 1 }), ping: async () => ({ ok: 1 }) }; }
}

class SqlClient extends EventEmitter {
  topology = { description: { type: 'Single' } };
  s = { options: { hosts: [] as { host: string; port: number }[] } };
  constructor(readonly store: SqlStore, private dbName: string) { super(); this.setMaxListeners(0); }
  db(name?: string) { return new SqlDb(this.store, name ?? this.dbName); }
  startSession() { return new SqlSession((log) => this.store.restore(log)); }
  async close() { await this.store.pool.end(); }
}

/**
 * Connect Mongoose to MariaDB or MySQL (a mysql:// or mariadb:// address) instead of MongoDB.
 * Every model, query and route keeps working unchanged.
 */
export async function connectSql(uri: string) {
  const url = new URL(uri.replace(/^mariadb:/, 'mysql:'));
  const pool = createPool({ uri: url.toString(), connectionLimit: 10, charset: 'utf8mb4', dateStrings: true });
  const store = new SqlStore(pool);
  await store.init();
  const client = new SqlClient(store, url.pathname.slice(1) || 'umrah');
  const conn = mongoose.connection as unknown as Record<string, unknown> & { onOpen: () => void; collections: Record<string, { onOpen: () => void }>; models: Record<string, mongoose.Model<unknown>> };
  conn.client = client;
  conn.db = client.db();
  conn.name = (conn.db as SqlDb).databaseName;
  conn.onOpen();
  for (const c of Object.values(conn.collections)) c.onOpen();
  await Promise.all(Object.values(conn.models).map((m) => m.init().catch(() => {})));
  return mongoose.connection;
}

export async function disconnectSql() {
  const client = (mongoose.connection as unknown as { client?: SqlClient }).client;
  if (client instanceof SqlClient) {
    await client.close();
    (mongoose.connection as unknown as { readyState: number }).readyState = 0;
  }
}
