-- Cut to 90: storage for optional Google sign-in, backup and sync.
-- Design: docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md
--
-- One table holds every synced record as JSON, keyed by (user, kind, id), so changes to the app's
-- saved data do not need a database migration. The server orders all changes with a revision number
-- from one sequence (phone clocks are never used), and deletions are kept as tombstones so other
-- phones learn about them.

create sequence if not exists public.sync_rev_seq;

create table public.sync_records (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       text        not null,
  id         text        not null,
  data       jsonb,                                   -- null once deleted
  rev        bigint      not null default nextval('public.sync_rev_seq'),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, kind, id),
  constraint sync_records_kind check (kind in ('profile', 'entry', 'day', 'weight', 'session', 'food', 'shop', 'prep')),
  constraint sync_records_id check (char_length(id) between 1 and 64),
  constraint sync_records_size check (data is null or pg_column_size(data) <= 65536),
  constraint sync_records_tombstone check ((deleted_at is null) = (data is not null))
);

create index sync_records_user_rev on public.sync_records (user_id, rev);

-- Every insert or update gets a fresh revision and timestamp, whoever writes it.
create function public.sync_records_touch() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.rev := nextval('public.sync_rev_seq');
  new.updated_at := now();
  return new;
end;
$$;

create trigger sync_records_touch
before insert or update on public.sync_records
for each row execute function public.sync_records_touch();

-- Row level security: a signed-in user can read only their own rows. Nobody writes to the table
-- directly; writes go through sync_push, which always uses the caller's own user id.
alter table public.sync_records enable row level security;

create policy "read own records" on public.sync_records
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.sync_records from anon, authenticated;
grant select on public.sync_records to authenticated;
revoke all on sequence public.sync_rev_seq from anon, authenticated;

-- sync_push(ops): save a batch of changes for the signed-in user.
-- ops is a JSON array of {kind, id, data} for an upsert or {kind, id, deleted: true} for a delete.
-- Returns the final state of each record. Pushing the same batch twice gives the same result, and a
-- deleted record stays deleted (a late edit from another phone cannot bring it back).
create function public.sync_push(ops jsonb)
returns table (kind text, id text, rev bigint, deleted boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  op jsonb;
  op_kind text;
  op_id text;
  is_delete boolean;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(ops) <> 'array' then
    raise exception 'ops must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(ops) > 500 then
    raise exception 'at most 500 changes per batch' using errcode = '54000';
  end if;

  -- One push at a time per user, so revisions for a user's rows become visible in order and a
  -- pull can never skip past a change that is still being saved.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  for op in select value from jsonb_array_elements(ops) loop
    op_kind := op->>'kind';
    op_id := op->>'id';
    is_delete := coalesce((op->>'deleted')::boolean, false);
    if op_kind is null or op_id is null then
      raise exception 'each change needs a kind and an id' using errcode = '22023';
    end if;
    if not is_delete and jsonb_typeof(op->'data') is distinct from 'object' then
      raise exception 'change % % needs a data object', op_kind, op_id using errcode = '22023';
    end if;

    insert into public.sync_records as r (user_id, kind, id, data, deleted_at)
    values (uid, op_kind, op_id,
            case when is_delete then null else op->'data' end,
            case when is_delete then now() else null end)
    on conflict on constraint sync_records_pkey do update
      set data = excluded.data, deleted_at = excluded.deleted_at
      where r.deleted_at is null;

    return query
      select r.kind, r.id, r.rev, r.deleted_at is not null
      from public.sync_records r
      where r.user_id = uid and r.kind = op_kind and r.id = op_id;
  end loop;
end;
$$;

-- sync_pull(after_rev, max_rows): the signed-in user's records changed after a revision, oldest
-- first, including deletions. The phone stores the last revision it applied and asks for more.
create function public.sync_pull(after_rev bigint, max_rows integer default 500)
returns table (kind text, id text, data jsonb, rev bigint, deleted boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.kind, r.id, r.data, r.rev, r.deleted_at is not null
  from public.sync_records r
  where r.user_id = (select auth.uid()) and r.rev > after_rev
  order by r.rev
  limit least(greatest(max_rows, 1), 1000);
$$;

-- delete_my_account(): removes the signed-in user. Every synced record goes with it (on delete cascade).
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
revoke all on function public.sync_pull(bigint, integer) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.sync_records_touch() from public, anon, authenticated;
grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(bigint, integer) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
