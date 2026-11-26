-- Cut to 90: who has Pro, and how many AI food logs each user has used today.
-- Design: docs/superpowers/specs/2026-11-26-ai-food-logging-design.md
--
-- Only the server writes here. The ai-food Edge Function (service role) checks Pro and takes one use from
-- the daily allowance before calling the AI provider, and gives it back if the provider fails.
-- Play Billing verification (later) is the only writer of entitlements.

create table public.entitlements (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  pro_until  timestamptz,                             -- null or past: not Pro
  source     text        not null default 'play' check (source in ('play', 'promo', 'test')),
  updated_at timestamptz not null default now()
);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,                              -- India date (Asia/Kolkata)
  n       int  not null default 0 check (n >= 0),
  primary key (user_id, day)
);

alter table public.entitlements enable row level security;
alter table public.ai_usage enable row level security;

-- Signed-in users may read their own rows (the app shows "Pro until" and "uses left today"); nobody writes from the app.
create policy entitlements_read_own on public.entitlements for select to authenticated using (user_id = (select auth.uid()));
create policy ai_usage_read_own on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.entitlements from anon, authenticated;
revoke insert, update, delete on public.ai_usage from anon, authenticated;

-- Takes one AI use for today if the user has Pro and is under the cap.
-- Returns the number used today after taking one, or -1 when not Pro, or -2 when the cap is reached.
create function public.ai_take(p_user uuid, p_cap int) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used int;
begin
  if not exists (select 1 from public.entitlements e where e.user_id = p_user and e.pro_until > now()) then
    return -1;
  end if;
  insert into public.ai_usage as u (user_id, day, n) values (p_user, today, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < p_cap
  returning u.n into used;
  if used is null then
    return -2;
  end if;
  return used;
end;
$$;

-- Gives back a use when the AI provider failed, so failures don't eat the allowance.
create function public.ai_refund(p_user uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage set n = greatest(n - 1, 0)
  where user_id = p_user and day = (now() at time zone 'Asia/Kolkata')::date;
$$;

-- Only the Edge Function's service role may call these; the app cannot grant itself uses.
revoke execute on function public.ai_take(uuid, int) from public, anon, authenticated;
revoke execute on function public.ai_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, int) to service_role;
grant execute on function public.ai_refund(uuid) to service_role;
grant select on public.entitlements, public.ai_usage to authenticated;
grant select, insert, update, delete on public.entitlements, public.ai_usage to service_role;
