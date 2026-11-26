-- AI logging for testers, before sign-in and billing exist.
-- The ai-food Edge Function accepts a tester code (the AI_TESTER_CODE secret) in place of a signed-in Pro user.
-- Testers have no user id, so they share one daily allowance, counted here. Only the function can touch it.

create table public.ai_tester_usage (
  day date primary key,                               -- India date (Asia/Kolkata), as for ai_usage
  n   int  not null default 0 check (n >= 0)
);

alter table public.ai_tester_usage enable row level security;
revoke all on public.ai_tester_usage from public, anon, authenticated;
grant select, insert, update, delete on public.ai_tester_usage to service_role;

-- Takes one use from today's shared tester allowance. Returns the uses so far today, or -2 when the cap is reached.
create function public.ai_take_tester(p_cap int) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used int;
begin
  insert into public.ai_tester_usage as u (day, n) values (today, 1)
  on conflict (day) do update set n = u.n + 1 where u.n < p_cap
  returning u.n into used;
  if used is null then
    return -2;
  end if;
  return used;
end;
$$;

-- Gives one use back after the AI provider failed.
create function public.ai_refund_tester() returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_tester_usage set n = greatest(n - 1, 0)
  where day = (now() at time zone 'Asia/Kolkata')::date;
$$;

revoke execute on function public.ai_take_tester(int) from public, anon, authenticated;
revoke execute on function public.ai_refund_tester() from public, anon, authenticated;
grant execute on function public.ai_take_tester(int) to service_role;
grant execute on function public.ai_refund_tester() to service_role;
