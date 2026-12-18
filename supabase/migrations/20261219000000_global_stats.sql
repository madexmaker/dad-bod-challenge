-- Numbers for the whole 42, for the Stats tab. Totals and counts only: nothing here
-- says which man did or didn't do a discipline, and private intake data is never read.

create or replace function public.global_stats(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today int;
  v_out jsonb;
begin
  if not (is_admin() or exists (select 1 from members where user_id = auth.uid())) then
    raise exception 'Join the 42 to see the numbers.' using errcode = '42501';
  end if;

  select coalesce((p_now at time zone time_zone)::date - start_date + 1, 0) into v_today from challenge;

  with st as (select * from member_stats(p_now)),
  days as (
    select d, (select count(*) from checkins c where c.day = d and c.counts)::int as hit
    from generate_series(1, greatest(0, least(v_today, 42))) d
  ),
  churches as (
    select min(btrim(church)) as name, count(*)::int as men,
           coalesce(sum(s.total_reps), 0)::int as reps
    from members m join st s on s.user_id = m.user_id
    group by lower(btrim(church))
  ),
  top as (
    select m.name, s.streak from members m join st s on s.user_id = m.user_id
    where s.streak > 0 order by s.streak desc, m.name limit 1
  )
  select jsonb_build_object(
    'day', v_today,
    'men', (select count(*) from members)::int,
    'squads', (select count(distinct squad) from members where squad is not null)::int,
    'churches', (select count(*) from churches)::int,
    'hit_today', (select count(*) from st where hit_today)::int,
    'in_the_money', (select count(*) from st where not out_of_the_money)::int,
    'total_reps', (select coalesce(sum(total_reps), 0) from st)::int,
    'total_hits', (select coalesce(sum(hits), 0) from st)::int,
    'possible_hits', (select count(*) from members)::int * greatest(0, least(v_today - 1, 42)),
    'hits_before_today', (select count(*) from checkins where counts and day < v_today)::int,
    'chapters', (select count(*) from checkins where word)::int,
    'checkins', (select count(*) from checkins)::int,
    'top_streak', (select streak from top),
    'top_streak_name', (select name from top),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'hit', hit) order by d) from days), '[]'),
    'by_church', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'men', men, 'reps', reps)
                                             order by men desc, reps desc, name) from churches), '[]')
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.global_stats(timestamptz) from public, anon;
grant execute on function public.global_stats(timestamptz) to authenticated;
