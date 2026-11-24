# Google sign-in and cloud sync: design

Status: draft for review, 25 November 2026. Nothing has been created in Supabase or Google Cloud yet.
Implements phase 2 of `2026-11-24-india-launch-design.md`. AI logging and the paid tier are out of scope (moved to after the first launch on 25 November 2026).

## 1. Why

Today every log, weight and workout lives only on one phone. Uninstalling, clearing app storage, losing the phone, or moving from a test build to the Play Store build erases it. Sign-in with backup and sync is the main protection against that, and it lets one person use the app on two phones.

## 2. Goals, non-goals, anti-goals

Goals
- Optional Google sign-in. Signed-in users get their data backed up and synced across phones and the website.
- The app stays offline-first: everything works with no network, and changes sync later.
- No data loss in any of these cases: first sign-in with existing data, an upload cut off halfway, two phones editing at once, sign-out, reinstall, account deletion by mistake on one phone only.
- Account deletion inside the app and on a web page, as Google Play requires.

Non-goals
- Sharing data between people, coaches or families.
- Real-time sync (a few seconds of delay is fine).
- Sign-in methods other than Google.

Anti-goals (would be a failure even if it works)
- Making sign-in required to use the app.
- Any path where local data is deleted before the server has confirmed it holds a copy.
- Putting a Supabase service key, or any other secret, inside the app.

## 3. Decisions needed from the owner

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Where the Supabase project lives | A: new project in the existing Pro organization. B: new free organization. C: new Pro organization. See section 4. | **B now, upgrade it to Pro before public launch.** Keeps Cut to 90 separate from the unrelated product in the existing organization. |
| D2 | What sign-out does on a phone | Keep the data on the phone, or remove it | **Ask every time**, defaulting to keep. Shared family phones are common. |
| D3 | First sign-in when both the phone and the account already have data | Merge, or replace the phone's data with the account's | **Merge by default**, with replace as a second choice. |
| D4 | Which data syncs | Everything, or skip some | Everything except the in-progress workout timer and the recent-foods list, which stay per phone. |

## 4. Cost comparison (checked against supabase.com/pricing on 25 November 2026)

| Option | Monthly cost | Backups | Pausing | Isolation |
|---|---|---|---|---|
| A. New project in the existing Pro organization | **US$10** (the organization's US$10 compute credit is already used by its existing project, so a second Micro project is billed in full) | Daily, kept 7 days | Never | Shares billing, members and spend cap with an unrelated product |
| B. New free organization | **US$0** | None automatic | Paused after 1 week with no activity | Fully separate |
| C. New Pro organization | **US$25** (includes one Micro project) | Daily, kept 7 days | Never | Fully separate |

Free plan limits: 2 active projects, 500 MB database, 50,000 monthly active users, 5 GB egress. Pro: 100,000 monthly active users included, 8 GB disk per project, 250 GB egress, and a spend cap that is on by default.

Recommendation: option B for development and the closed test (free, separate, Mumbai region `ap-south-1`), then upgrade that organization to Pro (option C, US$25 a month) before the public launch, so real users get daily backups and the project never pauses. Option A is cheaper over time but mixes Cut to 90 with another product's billing and admins; choose it only if that organization is yours and you are happy to keep them together.

A rough size check: one active user logs about 15 entries a day. At 1,000 users that is about 5.5 million rows a year of small records, well under the Pro disk allowance.

## 5. Architecture

```
Phone or browser                                   Supabase (Mumbai)
+--------------------------------+                 +----------------------------+
| Screens (unchanged)            |                 | Auth (Google)              |
| State S in memory              |                 | Postgres + row level       |
| IndexedDB: state  (as today)   |   push (RPC)    |   security                 |
|            outbox (new)        | --------------> | sync_push(ops)             |
|            sync meta (new)     | <-------------- | sync_pull(after_rev)       |
| Sync engine (new, lazy-loaded) |   pull (RPC)    | Edge Function:             |
+--------------------------------+                 |   delete-account           |
                                                   +----------------------------+
```

- IndexedDB stays the source of truth for the screens. The sync engine only moves changes in and out.
- The Supabase client library is loaded only after the user chooses to sign in, so the free offline app does not get heavier.
- Android: native Google sign-in through Credential Manager using `@capgo/capacitor-social-login` (documented with Supabase and Capacitor 8; the Capawesome Google Sign-In plugin is the alternative). It returns a Google ID token, which the app passes to `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })`. No web redirect is needed, which matters because the app's address is `https://localhost`.
- Web: Supabase's normal Google OAuth redirect.
- Google Cloud setup: one Web OAuth client (used by Supabase) and one Android OAuth client registered with the SHA-1 fingerprints of the upload key and of Google Play's app signing key. So the final app id and upload key must exist first.

## 6. Data model

Every table has `user_id uuid not null default auth.uid() references auth.users on delete cascade`, plus:
- `rev bigint not null`: set by a trigger from a single sequence on every insert or update. The server orders all changes; phone clocks are never used for ordering.
- `updated_at timestamptz not null default now()` (for people reading the data, not for sync).
- `deleted_at timestamptz`: a tombstone instead of a hard delete, so other phones learn about deletions.

| Table | Key | Holds | From `State` |
|---|---|---|---|
| `profiles` | `user_id` | `profile`, `targets`, `prefs` (jsonb) | `profile`, `targets`, `prefs` |
| `food_entries` | `(user_id, id)` | `day date`, `slot`, `name`, `fid`, `g`, `v jsonb` (29 values, nulls kept), `x jsonb`, `plan`, `t` | `days[d].e[]` |
| `day_meta` | `(user_id, day)` | `steps`, `hide jsonb` | `days[d].steps`, `days[d].hide` |
| `weights` | `(user_id, day)` | `kg` | `weights` |
| `workout_sessions` | `(user_id, id)` | `program_day`, `date`, `sets jsonb`, `t0`, `t1`, `done` | `lifts` (finished sessions only) |
| `custom_foods` | `(user_id, id)` | `food jsonb` | `myFoods` |
| `shop` | `user_id` | `items jsonb`, `have jsonb`, `trim`, `checked` | `shop` |
| `prep_done` | `(user_id, week)` | `done jsonb` | `prep` |
| `entitlements` | `user_id` | for the later paid tier; written only by the server | (none yet) |

Kept on the phone only: `recent` (recent foods), `active` (the workout in progress).

New record ids switch to `crypto.randomUUID()`. Existing ids (time plus 5 random characters) are kept as they are; they are unique per user in practice and the key includes `user_id`.

## 7. Row level security

- RLS on for every table.
- User tables: one policy for all operations: `using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))`.
- `entitlements`: users may only select their own row. Writes happen in Edge Functions with the service role key, which lives only in Supabase.
- `sync_push` and `sync_pull` are `security invoker` functions, so RLS applies inside them too.
- Tests: a second test user must get zero rows and fail every write against the first user's data (run against a local Supabase stack in CI).

## 8. Sync protocol

**Outbox.** Every local change also writes an operation to the `outbox` store in IndexedDB in the same transaction as the state save: `{ op_id, table, key, kind: 'upsert' | 'delete', payload }`. Repeated edits to the same record collapse into one operation.

**Push.** `sync_push(ops)` upserts by primary key in one transaction and returns the new `rev` for each record. Sending the same batch twice gives the same result, so a retry after a dropped connection can never create duplicates. Operations leave the outbox only after the server's reply arrives.

**Pull.** `sync_pull(after_rev, limit 500)` returns every row, tombstones included, with `rev > after_rev`, in `rev` order, with the next cursor. The phone stores the cursor only after the batch is applied and saved.

**When it runs.** On start, when the network comes back, when the app resumes, and 2 seconds after the last local change. Exponential back-off on errors, capped at 5 minutes. A small status line in Settings shows "Synced", "Waiting for network" or the last error.

**Conflicts.**
- Two phones edit the same record: the edit the server receives last wins. Records are small (one food entry, one day's weight), so this rarely loses anything meaningful.
- A pulled change for a record that still has a pending local operation is skipped; the local operation is pushed next and wins.
- Delete versus edit: the delete wins, and the edit is dropped. A deleted entry never comes back by surprise.
- `profiles`: merged field by field (profile, targets, prefs), last received wins per field.

## 9. First sign-in and migration

1. Before anything else, save a full copy of the local state as `backup-before-sync` in IndexedDB and offer a backup download.
2. Ask the server whether the account already has data.
3. Account empty: upload everything as outbox operations in batches of 500. A checkpoint records progress, so a cut-off upload resumes where it stopped. The phone marks the account as linked only after the server confirms the row counts.
4. Account has data and the phone has data: ask "Combine this phone's data with your account" (default) or "Replace this phone's data with your account's". Combine uploads the phone's records, then pulls; both sets are kept because their ids differ. Replace keeps `backup-before-sync` for 30 days before removing it.
5. Phone empty: pull everything.
6. Nothing local is ever deleted until the server has confirmed it holds a copy.

## 10. Sign-out, reinstall and deletion

- **Sign-out:** push any pending changes first (warn if offline), then ask whether to keep the data on this phone (default) or remove it.
- **Reinstall or new phone:** sign in, and the account's data comes back through a normal pull.
- **Delete account in the app:** confirm twice, then call the `delete-account` Edge Function, which checks the user's token and deletes the auth user; `on delete cascade` removes every row. Then ask whether to also clear this phone.
- **Delete account on the web:** a page on the website where the user signs in with Google and deletes their account the same way. Google Play needs this link in the listing.
- Backups: Supabase keeps daily backups for 7 days on Pro, so a deleted account is fully gone after at most 7 days. The privacy policy must say so.

## 11. Privacy and store declarations

Sign-in changes what the app collects. Before release:
- Privacy policy: name, email, food logs, weights and workouts stored in Supabase in Mumbai, why, how long, how to delete, and that backups expire after 7 days.
- Data safety form: personal info (name, email) and health and fitness data, collected, encrypted in transit, deletable on request, not shared.
- Consent: a short screen before the first sign-in saying what is uploaded.

## 12. Testing

Automated
- Unit tests for the sync engine against an in-memory fake server: outbox collapsing, retries after failure, cursor handling, delete-wins, pending-local-wins, checkpoint resume.
- RLS tests against a local Supabase stack: a second user can read and write nothing of the first user's.
- `migrate()` test for the new sync fields.

Manual, on two real phones (one low-end), before the closed test
1. Log food offline in airplane mode for a day, reconnect: everything appears on the second phone.
2. Edit the same entry on both phones while one is offline: the last one to reach the server wins, nothing is duplicated.
3. Delete an entry on phone A while phone B edits it offline: it stays deleted on both.
4. Kill the app halfway through the first upload of a large log: on restart it resumes, with no duplicates and nothing missing.
5. First sign-in on a second phone that already has its own data: choose Combine, then check both sets are there.
6. Set one phone's clock a day wrong: ordering is still correct.
7. Sign out and choose keep; sign out and choose remove; sign back in on each.
8. Uninstall, reinstall, sign in: all data returns.
9. Delete the account in the app, then sign in again: a fresh, empty account.
10. Delete the account from the web page while the phone is offline: on reconnect the phone shows it is signed out and asks what to do with local data.

## 13. Build order (each step its own pull request)

1. Supabase project (after D1), tables, RLS, `sync_push` and `sync_pull`, RLS tests. Migrations in `supabase/migrations/`.
2. Sync engine with the outbox, behind a hidden setting, with unit tests.
3. Google sign-in (Android and web) and the first-sign-in flow.
4. Sign-out, account deletion (Edge Function and web page), Settings status line.
5. Privacy policy and Data safety updates, then the two-phone test run above.

## 14. Left to the builder

Exact table and column names beyond those above, the outbox store layout, back-off details, and the Settings wording, within the rules in this document and `AGENTS.md` (plain English, sentence case, no em dashes).
