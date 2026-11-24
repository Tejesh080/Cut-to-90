# Sync client pieces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the phone-side pieces that sign-in (build step 3) plugs into, so step 3 is only the Google sign-in and the screens: saving sync progress on the phone, talking to the two database functions, and deciding when to sync.

**Architecture:** Three small modules next to the existing engine in `src/sync/`. None is wired into the app yet and none loads the Supabase library; the server adapter takes any object with an `rpc()` method, which is the shape of the Supabase client.

**Tech Stack:** TypeScript (strict), Vitest, `fake-indexeddb` (new dev dependency, tests only), PGlite (already used).

**Spec:** `docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md`, sections 5, 8 and 9.

## Global Constraints

- Same IndexedDB database as today (`cutto90`, version 1, store `kv`). No version bump, so old saves keep loading untouched.
- The phone's clock is never used for ordering; only for the "last synced" time shown to the user.
- Back-off on errors starts at 2 seconds and doubles, capped at 5 minutes. Local changes sync 2 seconds after the last one.
- No secrets, no Supabase keys, no new runtime dependencies.

## Review Focus

1. Saved sync progress that is missing or damaged (old app version, cleared site data): load must fall back to a fresh start, never throw.
2. The app being closed between saving the data and saving sync progress: the next sync must repeat safely (data saved first, progress second).
3. A sync requested while one is running: exactly one more run afterwards, never two at once.
4. The server returning an error object instead of rows (signed out, expired session): the adapter must throw with the server's message so the runner backs off.
5. Two phones syncing through the real SQL functions: both end with the same data.

---

### Task 1: Save sync progress and the pre-sync backup (`src/sync/store.ts`)

**Files:** Modify `src/state.ts` (export `kvGet`, `kvPut`, used by `loadState` and `writeState`). Create `src/sync/store.ts`. Test `tests/sync-store.test.ts`.

**Interfaces produced:**
- `kvGet(key: string): Promise<unknown>` and `kvPut(key: string, value: unknown): Promise<void>` in `src/state.ts`
- `loadMeta(): Promise<SyncMeta>` (key `sync`; anything not shaped like `SyncMeta` gives `emptyMeta()`)
- `saveMeta(m: SyncMeta): Promise<void>`
- `saveBackup(s: State, at: number): Promise<void>` and `loadBackup(): Promise<{ at: number; state: State } | null>` (key `backup-before-sync`)

- [ ] Tests (with `fake-indexeddb/auto`): meta round-trips; missing or damaged meta gives `emptyMeta()`; backup round-trips through `migrate()`; `loadState` and `writeState` still work.
- [ ] Implement, run `npm test`, commit.

### Task 2: Server adapter (`src/sync/server.ts`)

**Files:** Create `src/sync/server.ts`. Test `tests/sync-server.test.ts`.

**Interfaces:**
- Consumes `SyncServer`, `PushedRow`, `PulledRow` from `src/sync/engine.ts`.
- Produces `interface RpcClient { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> }` and `rpcServer(client: RpcClient): SyncServer`, calling `sync_push` with `{ ops }` and `sync_pull` with `{ after_rev, max_rows }`.

- [ ] Tests against PGlite running the real migration, with a fake client that answers the way PostgREST does (JSON rows): push then pull; signed out rejects with the server's message; two `SyncEngine`s on two phones converge, including a delete.
- [ ] Implement, run `npm test`, commit.

### Task 3: When to sync (`src/sync/runner.ts`)

**Files:** Create `src/sync/runner.ts`. Test `tests/sync-runner.test.ts`.

**Interfaces produced:**
- `type SyncStatus = { state: 'syncing' | 'synced' | 'offline' | 'error'; at?: number; error?: string }`
- `class SyncRunner` with options `{ sync(): Promise<{ pushed: number; pulled: number }>; persist(): Promise<void>; onPulled(): void; onStatus(s: SyncStatus): void; isOnline(): boolean; now?(): number }` and methods `changed()` (sync 2 s after the last call), `syncNow(): Promise<void>` (start, resume, network back), `stop()`.

- [ ] Tests with fake timers: debounce; one run at a time with exactly one follow-up; `persist` after every attempt, success or failure; back-off 2 s, 4 s, 8 s ... capped at 300 s, reset after a success; offline sets `offline` and does not retry by itself; `onPulled` only when something was pulled.
- [ ] Implement, run `npm test` and `npm run build`, commit, open the pull request.
