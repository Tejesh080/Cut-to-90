# Supabase

Database for optional Google sign-in, backup and sync. Design: `docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md`.

## What is here

`migrations/20261125000000_sync.sql` creates:

| Object | Purpose |
|---|---|
| `public.sync_records` | Every synced record for every user, as JSON, keyed by `(user_id, kind, id)`. Kinds: `profile`, `entry`, `day`, `weight`, `session`, `food`, `shop`, `prep`. |
| `rev` (from `public.sync_rev_seq`) | Set by a trigger on every write. The server orders all changes; phone clocks are never used. |
| `deleted_at` | Tombstone. A deleted record keeps its key with `data = null` so other phones learn about the deletion. |
| `sync_push(ops jsonb)` | The only way to write. Saves a batch of up to 500 changes for the signed-in user, one batch at a time per user, and returns each record's final state. Repeating a batch is harmless; a deleted record stays deleted. |
| `sync_pull(after_rev, max_rows)` | The signed-in user's records changed after a revision, oldest first, including deletions. |
| `delete_my_account()` | Deletes the signed-in user; all their records go with them. |

Two choices differ from the first draft of the design (section 6), for simpler and safer sync:
- **One JSON table instead of a table per data type.** One security rule and one push and pull path to get right, and changes to the app's saved data need no database migration. Constraints still check the kind, id length (64 characters) and record size (64 kB).
- **Writes only through `sync_push`**, a `security definer` function that always uses the caller's own user id and takes a per-user lock. Clients can read their own rows directly but cannot insert or update the table.

## Security

- Row level security is on. Signed-in users can select only their own rows. Signed-out requests can do nothing.
- No service role key is needed by the app.
- `tests/db.test.ts` runs this migration in an in-process Postgres (PGlite) with stand-ins for Supabase's roles and `auth.uid()`, and checks that users cannot see or change each other's data, that signed-out requests are refused, and that deletion removes only the right user's data.

## Applying

Once the Supabase project exists (free organization, Mumbai region `ap-south-1`), apply migrations in filename order, either with the Supabase CLI (`supabase db push`) or through the Supabase connector. Never edit a migration that has already been applied; add a new one.
