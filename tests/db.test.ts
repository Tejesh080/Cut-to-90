import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

// The real migration, run against an in-process Postgres with small stand-ins for what Supabase provides
// (the anon and authenticated roles, auth.users and auth.uid()), so row level security is tested for real.
const MIGRATION = readFileSync(new URL('../supabase/migrations/20261125000000_sync.sql', import.meta.url), 'utf8');
const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
`;

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

interface PushRow { kind: string; id: string; rev: number; deleted: boolean }
interface PullRow { kind: string; id: string; data: unknown; rev: number; deleted: boolean }

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  await db.exec(MIGRATION);
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
});

/** Run fn as a signed-in user (or signed out when uid is null), the way Supabase sets up each request. */
async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}
const push = async (ops: object[]) =>
  (await db.query<PushRow>('select kind, id, rev::float8 as rev, deleted from public.sync_push($1::jsonb)', [JSON.stringify(ops)])).rows;
const pull = async (after = 0, limit = 500) =>
  (await db.query<PullRow>('select kind, id, data, rev::float8 as rev, deleted from public.sync_pull($1, $2)', [after, limit])).rows;
const entry = (id: string, kcal: number) => ({ kind: 'entry', id, data: { day: '2026-11-25', name: 'Dal', v: [kcal] } });

describe('sync database', () => {
  it('saves pushed records and returns increasing revisions', async () => {
    const res = await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    expect(res.map((r) => r.id)).toEqual(['e1', 'e2']);
    expect(res[1].rev).toBeGreaterThan(res[0].rev);
    expect(res.every((r) => !r.deleted)).toBe(true);
  });

  it('pulls only records newer than the cursor, oldest first, up to the limit', async () => {
    const [first] = await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([entry('e2', 200), entry('e3', 300)]));
    const newer = await as(A, () => pull(first.rev));
    expect(newer.map((r) => r.id)).toEqual(['e2', 'e3']);
    expect(newer[0].data).toEqual(entry('e2', 200).data);
    const limited = await as(A, () => pull(0, 2));
    expect(limited.map((r) => r.id)).toEqual(['e1', 'e2']);
  });

  it("never lets a user see or change another user's records", async () => {
    await as(A, () => push([entry('e1', 100)]));
    expect(await as(B, () => pull())).toEqual([]);
    expect((await as(B, () => db.query('select * from public.sync_records'))).rows).toEqual([]);
    await as(B, () => push([entry('e1', 999)]));
    const mine = await as(A, () => pull());
    expect(mine).toHaveLength(1);
    expect(mine[0].data).toEqual(entry('e1', 100).data);
  });

  it('lets signed-out requests neither read nor write', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await expect(as(null, () => push([entry('e9', 1)]))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => pull())).rejects.toThrow(/permission denied/);
    await expect(as(null, () => db.query('select * from public.sync_records'))).rejects.toThrow(/permission denied/);
  });

  it('allows writes only through sync_push, not directly to the table', async () => {
    await expect(
      as(A, () => db.query(`insert into public.sync_records (user_id, kind, id, data) values ('${A}', 'entry', 'x', '{}')`)),
    ).rejects.toThrow(/permission denied/);
    await as(A, () => push([entry('e1', 100)]));
    await expect(as(A, () => db.query(`update public.sync_records set data = '{}'`))).rejects.toThrow(/permission denied/);
  });

  it('keeps one record when the same change is pushed twice', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([entry('e1', 100)]));
    const rows = await as(A, () => pull());
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toEqual(entry('e1', 100).data);
  });

  it('keeps a deleted record deleted when an older edit arrives later', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([{ kind: 'entry', id: 'e1', deleted: true }]));
    const [late] = await as(A, () => push([entry('e1', 150)]));
    expect(late.deleted).toBe(true);
    const [row] = await as(A, () => pull());
    expect(row.deleted).toBe(true);
    expect(row.data).toBeNull();
  });

  it('rejects batches over 500 changes, unknown kinds and oversized records', async () => {
    const many = Array.from({ length: 501 }, (_, i) => entry(`e${i}`, i));
    await expect(as(A, () => push(many))).rejects.toThrow(/at most 500/);
    await expect(as(A, () => push([{ kind: 'nonsense', id: 'x', data: {} }]))).rejects.toThrow(/sync_records_kind/);
    await expect(as(A, () => push([{ kind: 'entry', id: 'big', data: { s: 'x'.repeat(70000) } }]))).rejects.toThrow(/sync_records_size/);
    expect(await as(A, () => pull())).toEqual([]);
  });

  it("deletes the account and all of that user's records, and nobody else's", async () => {
    await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    await as(B, () => push([entry('e1', 300)]));
    await as(A, () => db.query('select public.delete_my_account()'));
    const counts = (await db.query<{ user_id: string; n: number }>('select user_id, count(*)::int as n from public.sync_records group by user_id')).rows;
    expect(counts).toEqual([{ user_id: B, n: 1 }]);
    expect((await db.query(`select 1 from auth.users where id = '${A}'`)).rows).toHaveLength(0);
  });
});
