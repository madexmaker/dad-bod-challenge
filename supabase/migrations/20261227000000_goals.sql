-- Baseline goals. Each man picks one when he joins: lose weight, more push-ups, or a faster mile.
-- He tests it on Day 0 (week 0), every Sunday (Days 7-35, weeks 1-5) and on Day 42 (week 6).
-- Weekly results are for his squad only. His captain (or an admin) confirms the Day 42 result,
-- which goes on the final leaderboard. He keeps his $100 only if he meets it and keeps the miss rules.
-- Weight itself never leaves the admins: the squad and leaderboard see pounds lost.

alter table public.members
  add column if not exists goal_type text check (goal_type in ('weight', 'pushups', 'mile')),
  add column if not exists goal_target numeric check (goal_target > 0);

create table if not exists public.goal_tests (
  user_id uuid not null references public.members (user_id) on delete cascade,
  week int not null check (week between 0 and 6),
  value numeric not null check (value > 0),
  entered_at timestamptz not null default now(),
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  primary key (user_id, week)
);
alter table public.goal_tests enable row level security; -- no policies: only the functions below read or write it
revoke all on public.goal_tests from public, anon, authenticated;

-- Smallest target allowed: 6 lb lost, 10 more push-ups, 60 seconds off the mile.
create or replace function public.goal_floor(p_type text) returns numeric
language sql immutable as $$
  select case p_type when 'weight' then 6 when 'pushups' then 10 when 'mile' then 60 end::numeric;
$$;

-- How far he has come: pounds lost, push-ups gained, seconds cut.
create or replace function public.goal_gain(p_type text, p_baseline numeric, p_value numeric) returns numeric
language sql immutable as $$
  select case when p_type = 'pushups' then p_value - p_baseline else p_baseline - p_value end;
$$;

create or replace function public.goal_value_ok(p_type text, p_value numeric) returns boolean
language sql immutable as $$
  select case p_type
    when 'weight' then p_value between 80 and 600
    when 'pushups' then p_value between 0 and 500 and p_value = trunc(p_value)
    when 'mile' then p_value between 240 and 3600 and p_value = trunc(p_value)
    else false end;
$$;

create or replace function public.challenge_day(p_now timestamptz default now()) returns int
language sql stable security definer set search_path = public as $$
  select (p_now at time zone time_zone)::date - start_date + 1 from challenge where start_date is not null;
$$;

-- He sets his goal and Day 0 result before Day 1. Once Day 1 starts it's locked (an admin can still change it).
create or replace function public.set_goal(p_type text, p_target numeric, p_baseline numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_day int := challenge_day();
begin
  if auth.uid() is null or not exists (select 1 from members where user_id = auth.uid()) then
    raise exception 'Join first.' using errcode = '42501';
  end if;
  if p_type not in ('weight', 'pushups', 'mile') then raise exception 'Pick a goal.' using errcode = 'P0001'; end if;
  if v_day >= 1 and exists (select 1 from members where user_id = auth.uid() and goal_type is not null) then
    raise exception 'Your goal is locked in for the 42. Ask an admin if it needs fixing.' using errcode = 'P0001';
  end if;
  if not goal_value_ok(p_type, p_baseline) then raise exception 'That Day 0 number doesn''t look right.' using errcode = 'P0001'; end if;
  if p_target is null or p_target < goal_floor(p_type) then
    raise exception 'Aim higher: at least %.', case p_type when 'weight' then '6 lb' when 'pushups' then '10 more push-ups' else '1 minute faster' end
      using errcode = 'P0001';
  end if;
  if p_type = 'pushups' and p_target <> trunc(p_target) then raise exception 'Whole push-ups only.' using errcode = 'P0001'; end if;
  if p_type = 'mile' and p_target >= p_baseline - 240 then raise exception 'That would be a mile under 4 minutes.' using errcode = 'P0001'; end if;
  if p_type = 'weight' and p_baseline - p_target < 80 then raise exception 'That target is too low.' using errcode = 'P0001'; end if;
  update members set goal_type = p_type, goal_target = p_target where user_id = auth.uid();
  insert into goal_tests (user_id, week, value) values (auth.uid(), 0, p_baseline)
  on conflict (user_id, week) do update set value = excluded.value, entered_at = now();
  delete from goal_tests where user_id = auth.uid() and week > 0; -- a changed goal starts clean (only possible before Day 1)
end $$;

-- Sunday tests: Days 7, 14, 21, 28, 35, that day only. Final test: Day 42 onward, until his captain confirms it.
create or replace function public.log_goal_test(p_value numeric) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_day int := challenge_day();
  v_type text;
  v_week int;
begin
  select goal_type into v_type from members where user_id = auth.uid();
  if v_type is null then raise exception 'Set your goal first.' using errcode = 'P0001'; end if;
  if v_day between 7 and 35 and v_day % 7 = 0 then v_week := v_day / 7;
  elsif v_day >= 42 then v_week := 6;
  else raise exception 'Goal tests are on Sundays.' using errcode = 'P0001';
  end if;
  if not goal_value_ok(v_type, p_value) then raise exception 'That number doesn''t look right.' using errcode = 'P0001'; end if;
  if v_week = 6 and exists (select 1 from goal_tests where user_id = auth.uid() and week = 6 and confirmed_at is not null) then
    raise exception 'Your final result is confirmed.' using errcode = 'P0001';
  end if;
  insert into goal_tests (user_id, week, value) values (auth.uid(), v_week, p_value)
  on conflict (user_id, week) do update set value = excluded.value, entered_at = now();
  return v_week;
end $$;

-- His captain confirms the Day 42 result. A captain's own result, and any other, an admin can confirm.
create or replace function public.confirm_goal_test(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad text;
begin
  select squad into v_squad from members where user_id = p_user;
  if not (is_admin() or (p_user <> auth.uid() and v_squad is not null and is_captain_of(v_squad))) then
    raise exception 'Only his captain or an admin can confirm.' using errcode = '42501';
  end if;
  update goal_tests set confirmed_by = auth.uid(), confirmed_at = now() where user_id = p_user and week = 6;
  if not found then raise exception 'No final result yet.' using errcode = 'P0001'; end if;
end $$;

-- His own goal and every test, with real numbers.
create or replace function public.my_goal_tests()
returns table (week int, value numeric, confirmed boolean)
language sql stable security definer set search_path = public as $$
  select t.week, t.value, t.confirmed_at is not null from goal_tests t where t.user_id = auth.uid() order by t.week;
$$;

-- A squad's tests, for the squad and the admins. Weight shows as pounds lost only.
create or replace function public.squad_goals(p_letter text)
returns table (user_id uuid, goal_type text, goal_target numeric, week int, value numeric, gain numeric, confirmed boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (is_admin() or my_squad() = p_letter) then raise exception 'Your squad only.' using errcode = '42501'; end if;
  return query
  select m.user_id, m.goal_type, m.goal_target, t.week,
         case when m.goal_type = 'weight' then null else t.value end,
         goal_gain(m.goal_type, b.value, t.value), t.confirmed_at is not null
  from members m
  join goal_tests b on b.user_id = m.user_id and b.week = 0
  join goal_tests t on t.user_id = m.user_id
  where m.squad = p_letter and m.goal_type is not null
  order by m.user_id, t.week;
end $$;

-- The final leaderboard: every confirmed Day 42 result, for everyone.
create or replace function public.final_goal_board()
returns table (user_id uuid, name text, squad text, goal_type text, goal_target numeric, gain numeric, met boolean, kept_100 boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.name, m.squad, m.goal_type, m.goal_target,
         goal_gain(m.goal_type, b.value, f.value),
         goal_gain(m.goal_type, b.value, f.value) >= m.goal_target,
         goal_gain(m.goal_type, b.value, f.value) >= m.goal_target and not coalesce(st.out_of_the_money, true)
  from members m
  join goal_tests b on b.user_id = m.user_id and b.week = 0
  join goal_tests f on f.user_id = m.user_id and f.week = 6 and f.confirmed_at is not null
  left join member_stats() st on st.user_id = m.user_id
  where m.goal_type is not null;
$$;

-- Admins set or fix any man's goal, any time.
create or replace function public.admin_set_goal(p_user uuid, p_type text, p_target numeric, p_baseline numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if p_type not in ('weight', 'pushups', 'mile') or not goal_value_ok(p_type, p_baseline) or p_target is null or p_target <= 0 then
    raise exception 'Check the goal, target and Day 0 number.' using errcode = 'P0001';
  end if;
  update members set goal_type = p_type, goal_target = p_target where user_id = p_user;
  if not found then raise exception 'No such man.' using errcode = 'P0001'; end if;
  insert into goal_tests (user_id, week, value) values (p_user, 0, p_baseline)
  on conflict (user_id, week) do update set value = excluded.value, entered_at = now();
end $$;

revoke execute on function public.goal_floor(text), public.goal_gain(text, numeric, numeric), public.goal_value_ok(text, numeric),
  public.challenge_day(timestamptz), public.set_goal(text, numeric, numeric), public.log_goal_test(numeric),
  public.confirm_goal_test(uuid), public.my_goal_tests(), public.squad_goals(text), public.final_goal_board(),
  public.admin_set_goal(uuid, text, numeric, numeric) from public, anon;
grant execute on function public.goal_floor(text), public.set_goal(text, numeric, numeric), public.log_goal_test(numeric),
  public.confirm_goal_test(uuid), public.my_goal_tests(), public.squad_goals(text), public.final_goal_board(),
  public.admin_set_goal(uuid, text, numeric, numeric) to authenticated;
