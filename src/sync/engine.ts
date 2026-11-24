import type { State } from '../state';
import { applyRecord, recKey, toRecords, type Kind, type Op, type RecData } from './records';

// Phone-side sync. Local changes are found by comparing the save with what was last synced
// (a small hash per record), queued in an outbox, pushed in batches, and only removed from the
// outbox once the server confirms them. Server changes are pulled after the last revision seen.
// The server orders every change; this phone's clock is never used.

export interface PushedRow {
  kind: Kind;
  id: string;
  rev: number;
  deleted: boolean;
}
export interface PulledRow extends PushedRow {
  data: RecData | null;
}
/** The two calls the server offers (Supabase RPCs sync_push and sync_pull, or a test double). */
export interface SyncServer {
  push(ops: Op[]): Promise<PushedRow[]>;
  pull(afterRev: number, limit: number): Promise<PulledRow[]>;
}
/** What the phone remembers between syncs. The caller saves it after every sync. */
export interface SyncMeta {
  /** Highest server revision applied on this phone. */
  cursor: number;
  /** Changes not yet confirmed by the server, at most one per record. */
  outbox: Op[];
  /** Hash of each record as last synced or captured, keyed by kind/id. */
  base: Record<string, string>;
  /** True once the first download has finished, so a new phone never overwrites the account. */
  started: boolean;
}
export const emptyMeta = (): SyncMeta => ({ cursor: 0, outbox: [], base: {}, started: false });

export const PUSH_BATCH = 500;

/** 53-bit string hash (cyrb53); enough to notice that a record changed. */
function hash(str: string): string {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const hashData = (data: RecData) => hash(JSON.stringify(data));

export class SyncEngine {
  private readonly server: SyncServer;
  private readonly meta: SyncMeta;
  private readonly getState: () => State;
  private readonly pageSize: number;

  constructor(o: { server: SyncServer; meta: SyncMeta; getState: () => State; pageSize?: number }) {
    this.server = o.server;
    this.meta = o.meta;
    this.getState = o.getState;
    this.pageSize = o.pageSize ?? 500;
  }

  /** One full round: (first time only) download, then record local changes, upload them, download others'. */
  async sync(): Promise<{ pushed: number; pulled: number }> {
    let pulled = 0;
    if (!this.meta.started) {
      // A new phone takes the account's copy first, so its empty defaults never overwrite real data.
      pulled += await this.pullAll();
      this.meta.started = true;
    }
    this.capture();
    const pushed = await this.pushAll();
    pulled += await this.pullAll();
    return { pushed, pulled };
  }

  /** Queue every record that changed since it was last synced or captured. */
  capture(): void {
    const recs = toRecords(this.getState());
    const base = this.meta.base;
    for (const [key, rec] of recs) {
      const h = hashData(rec.data);
      if (base[key] !== h) {
        this.queue({ kind: rec.kind, id: rec.id, data: rec.data });
        base[key] = h;
      }
    }
    for (const key of Object.keys(base)) {
      if (!recs.has(key)) {
        const [kind, ...rest] = key.split('/');
        this.queue({ kind: kind as Kind, id: rest.join('/'), deleted: true });
        delete base[key];
      }
    }
  }

  private queue(op: Op) {
    const key = recKey(op.kind, op.id);
    const i = this.meta.outbox.findIndex((o) => recKey(o.kind, o.id) === key);
    if (i >= 0) this.meta.outbox[i] = op;
    else this.meta.outbox.push(op);
  }

  private async pushAll(): Promise<number> {
    let pushed = 0;
    while (this.meta.outbox.length) {
      const batch = this.meta.outbox.slice(0, PUSH_BATCH);
      const res = await this.server.push(batch);
      // Remove only the ops that were sent; a newer change queued meanwhile stays. If the server
      // kept a record deleted, the pull that always follows applies that deletion here.
      this.meta.outbox = this.meta.outbox.filter((op) => !batch.includes(op));
      pushed += res.length;
    }
    return pushed;
  }

  private async pullAll(): Promise<number> {
    let total = 0;
    for (;;) {
      const rows = await this.server.pull(this.meta.cursor, this.pageSize);
      if (!rows.length) break;
      const pending = new Set(this.meta.outbox.map((o) => recKey(o.kind, o.id)));
      this.applyRows(rows.filter((r) => !pending.has(recKey(r.kind, r.id))));
      this.meta.cursor = Math.max(this.meta.cursor, ...rows.map((r) => r.rev));
      total += rows.length;
      if (rows.length < this.pageSize) break;
    }
    return total;
  }

  /** Apply server rows to the save and remember them as synced. */
  private applyRows(rows: PulledRow[]) {
    if (!rows.length) return;
    const s = this.getState();
    for (const r of rows) applyRecord(s, r.kind, r.id, r.deleted ? null : r.data);
    const recs = toRecords(s);
    for (const r of rows) {
      const key = recKey(r.kind, r.id);
      const rec = recs.get(key);
      if (rec) this.meta.base[key] = hashData(rec.data);
      else delete this.meta.base[key];
    }
  }
}
