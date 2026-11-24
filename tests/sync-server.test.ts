import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultState, type State } from '../src/state';
import { SyncEngine, emptyMeta } from '../src/sync/engine';
import { rpcServer, type RpcClient } from '../src/sync/server';
import { asUser, freshDb } from './pg';

const A = '00000000-0000-4000-8000-00000000000a';

let db: PGlite;
beforeEach(async () => {
  db = await freshDb([A]);
});

/**
 * Stands in for the Supabase client: runs the named function as the signed-in user and answers the way
 * PostgREST does, with rows as JSON (big numbers become plain numbers) or an error object, never a throw.
 */
function client(uid: string | null): RpcClient & { calls: { fn: string; args: Record<string, unknown> }[] } {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    async rpc(fn, args) {
      calls.push({ fn, args });
      const sql: Record<string, [string, unknown[]]> = {
        sync_push: ['select coalesce(jsonb_agg(t), $2::jsonb) as rows from public.sync_push($1::jsonb) t', [JSON.stringify(args.ops), '[]']],
        sync_pull: ['select coalesce(jsonb_agg(t), $3::jsonb) as rows from public.sync_pull($1, $2) t', [args.after_rev, args.max_rows, '[]']],
      };
      if (!sql[fn]) return { data: null, error: { message: `Could not find the function public.${fn}` } };
      try {
        const res = await asUser(db, uid, () => db.query<{ rows: unknown }>(sql[fn][0], sql[fn][1]));
        return { data: res.rows[0].rows, error: null };
      } catch (e) {
        return { data: null, error: { message: (e as Error).message } };
      }
    },
  };
}

const entry = (id: string, kcal: number) => ({ id, slot: 'b' as const, name: 'Dal', fid: 'i-1', g: 100, v: [kcal, 5], t: 1 });

describe('server adapter', () => {
  it('sends changes to sync_push and reads them back from sync_pull', async () => {
    const c = client(A);
    const server = rpcServer(c);
    const pushed = await server.push([
      { kind: 'weight', id: '2026-11-25', data: { kg: 91.4 } },
      { kind: 'weight', id: '2026-11-24', deleted: true },
    ]);
    expect(pushed).toEqual([
      { kind: 'weight', id: '2026-11-25', rev: expect.any(Number), deleted: false },
      { kind: 'weight', id: '2026-11-24', rev: expect.any(Number), deleted: true },
    ]);
    const pulled = await server.pull(0, 10);
    expect(pulled.map((r) => [r.id, r.data, r.deleted])).toEqual([
      ['2026-11-25', { kg: 91.4 }, false],
      ['2026-11-24', null, true],
    ]);
    expect(await server.pull(pulled[1].rev, 10)).toEqual([]);
    expect(c.calls.map((x) => x.fn)).toEqual(['sync_push', 'sync_pull', 'sync_pull']);
    expect(c.calls[1].args).toEqual({ after_rev: 0, max_rows: 10 });
  });

  it("passes on the server's reason when a call is refused", async () => {
    const server = rpcServer(client(null));
    await expect(server.push([{ kind: 'weight', id: 'd', data: { kg: 1 } }])).rejects.toThrow(/permission denied/);
    await expect(server.pull(0, 10)).rejects.toThrow(/permission denied/);
  });

  it('refuses a reply that is not a list of rows', async () => {
    const odd: RpcClient = { rpc: async () => ({ data: { rows: 1 }, error: null }) };
    await expect(rpcServer(odd).pull(0, 10)).rejects.toThrow(/unexpected reply/i);
    await expect(rpcServer(odd).push([])).rejects.toThrow(/unexpected reply/i);
  });

  it('lets two phones on one account end up with the same data, deletes included', async () => {
    const phone = (s: State) => {
      const meta = emptyMeta();
      return { s, meta, engine: new SyncEngine({ server: rpcServer(client(A)), meta, getState: () => s }) };
    };
    const first = defaultState();
    first.days['2026-11-25'] = { e: [entry('e1', 300), entry('e2', 150)] };
    first.weights['2026-11-25'] = 91.4;
    const a = phone(first);
    const b = phone(defaultState());

    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.days['2026-11-25'].e.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(b.s.weights).toEqual({ '2026-11-25': 91.4 });

    b.s.days['2026-11-25'].e = b.s.days['2026-11-25'].e.filter((e) => e.id !== 'e1');
    b.s.weights['2026-11-26'] = 91.1;
    await b.engine.sync();
    await a.engine.sync();
    expect(a.s.days['2026-11-25'].e.map((e) => e.id)).toEqual(['e2']);
    expect(a.s.weights).toEqual({ '2026-11-25': 91.4, '2026-11-26': 91.1 });
    expect(a.meta.outbox).toEqual([]);
    expect(b.meta.outbox).toEqual([]);
  });
});
