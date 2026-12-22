import { randomUUID } from 'node:crypto';

export type Undo = { table: string; id: string; before: Record<string, unknown> | null };

/**
 * A session with simple transactions: every write made with the session records the
 * document as it was, and an aborted transaction writes those back (in reverse order).
 */
export class SqlSession {
  id = { id: randomUUID() };
  hasEnded = false;
  transaction: { state: string; isActive: boolean } = { state: 'NO_TRANSACTION', isActive: false };
  undo: Undo[] = [];
  constructor(private restore: (log: Undo[]) => Promise<void>) {}
  inTransaction() { return this.transaction.isActive; }
  startTransaction() { this.undo = []; this.transaction = { state: 'TRANSACTION_IN_PROGRESS', isActive: true }; }
  async commitTransaction() { this.undo = []; this.transaction = { state: 'TRANSACTION_COMMITTED', isActive: false }; }
  async abortTransaction() {
    const log = this.undo.reverse();
    this.undo = [];
    this.transaction = { state: 'TRANSACTION_ABORTED', isActive: false };
    await this.restore(log);
  }
  async withTransaction<T>(fn: (s: SqlSession) => Promise<T>): Promise<T> {
    this.startTransaction();
    try {
      const out = await fn(this);
      await this.commitTransaction();
      return out;
    } catch (e) {
      await this.abortTransaction();
      throw e;
    }
  }
  async endSession() { if (this.transaction.isActive) await this.abortTransaction(); this.hasEnded = true; }
  /** Called by the store before each write that carries this session. */
  record(u: Undo) { if (this.transaction.isActive) this.undo.push(u); }
}
