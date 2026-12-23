-- The $100 rule, tightened: at most one miss in each Monday-to-Sunday week (Days 1-7, 8-14, ...),
-- and still never two misses in a row, across weeks too. Six weeks, one miss each: 36 of 42 days, 1,800 reps.
create or replace function public.member_stats(p_now timestamptz default now())
returns table (
  user_id uuid, hits int, misses int, streak int, total_reps int, points int,
  two_in_a_row boolean, out_of_the_money boolean, hit_today boolean, missed_yesterday boolean
)
language sql stable security definer set search_path = public as $$
  with td as (
    select coalesce((p_now at time zone time_zone)::date - start_date + 1, 0) as today from challenge
  ),
  week_misses as (
    select m.user_id, (d - 1) / 7 as week,
           count(*) filter (where d < td.today and not coalesce(c.counts, false)) as misses
    from members m
    cross join generate_series(1, 42) d
    cross join td
    left join checkins c on c.user_id = m.user_id and c.day = d
    group by m.user_id, (d - 1) / 7
  ),
  doubled as (
    select w.user_id, bool_or(w.misses > 1) as two_in_a_week from week_misses w group by w.user_id
  )
  select s.user_id, s.hits, s.misses, s.streak, s.total_reps, s.points, s.two_in_a_row,
         (s.two_in_a_row or s.misses > 6 or coalesce(dw.two_in_a_week, false)),
         s.hit_today, s.missed_yesterday
  from _member_stats(p_now) s
  left join doubled dw on dw.user_id = s.user_id;
$$;
revoke all on function public.member_stats(timestamptz) from public, anon, authenticated;
