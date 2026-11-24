import type { PulledRow, PushedRow, SyncServer } from './engine';
import type { Kind, Op, RecData } from './records';

// Connects the sync engine to the two database functions (supabase/migrations). Takes anything
// shaped like the Supabase client, so this file does not load the Supabase library itself.

/** The one method of the Supabase client used here: `supabase.rpc(fn, args)`. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

async function call(client: RpcClient, fn: string, args: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(error.message);
  if (!Array.isArray(data) || !data.every((r) => r && typeof r === 'object')) throw new Error(`Unexpected reply from ${fn}`);
  return data as Record<string, unknown>[];
}

const pushed = (r: Record<string, unknown>): PushedRow => ({
  kind: r.kind as Kind,
  id: String(r.id),
  rev: Number(r.rev),
  deleted: r.deleted === true,
});

export function rpcServer(client: RpcClient): SyncServer {
  return {
    async push(ops: Op[]) {
      return (await call(client, 'sync_push', { ops })).map(pushed);
    },
    async pull(afterRev: number, limit: number): Promise<PulledRow[]> {
      const rows = await call(client, 'sync_pull', { after_rev: afterRev, max_rows: limit });
      return rows.map((r) => ({ ...pushed(r), data: (r.data ?? null) as RecData | null }));
    },
  };
}
