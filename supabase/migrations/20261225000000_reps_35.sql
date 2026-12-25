-- Every daily rep set goes from 25 to 35: push-ups from Day 1, sit-ups from Day 15, squats from Day 29.
-- Daily totals 35, 70, 105. All 42 days is 2,940 reps; one miss a week leaves 2,520.
create or replace function public.checkin_reps(p_reps jsonb, p_day int) returns int
language sql immutable as $$
  select 35 * count(*)::int from unnest(required_reps(p_day)) k where coalesce((p_reps ->> k)::boolean, false);
$$;

-- The Day 1 reminder says 35. Otherwise unchanged from 20261218000000_notifications.sql.
create or replace function public.due_reminders(p_now timestamptz default now())
returns table (user_id uuid, kind text, for_date date, title text, body text, url text)
language sql stable security definer set search_path = public as $$
  with clock as (
    select (p_now at time zone c.time_zone)::date as today,
           (p_now at time zone c.time_zone)::time as t,
           (p_now at time zone c.time_zone)::date - c.start_date + 1 as day
    from challenge c where c.start_date is not null
  ),
  candidates as (
    select m.user_id, k.kind, k.title, k.body, k.url, clock.today
    from members m
    cross join clock
    join member_stats(p_now) st on st.user_id = m.user_id
    cross join lateral (values
      ('day1', clock.day = 1 and clock.t >= '06:00' and clock.t < '12:00',
       'Day 1. 35 push-ups. Let''s go.', 'Water is your only drink. Read John 1.', '/'),
      ('phase', clock.day = 15 and clock.t >= '06:00' and clock.t < '12:00',
       'Stakes just went up. Sit-ups join the stack.', 'No refined sugar starts today too.', '/'),
      ('phase', clock.day = 29 and clock.t >= '06:00' and clock.t < '12:00',
       'Stakes just went up. Squats join the stack.', 'Protein at every meal starts today too.', '/'),
      ('missed', clock.day between 2 and 42 and st.missed_yesterday
                 and clock.t >= '07:00' and clock.t < '12:00',
       'You missed yesterday. Today is non-negotiable.', 'Get your reps in before 9pm.', '/'),
      ('nudge', clock.day between 1 and 42 and not st.hit_today
                and clock.t >= '18:00' and clock.t < '20:30',
       'Your squad''s posting. Where are you?', 'Reps count until 9pm.', '/'),
      ('lastcall', clock.day between 1 and 42 and not st.hit_today
                   and clock.t >= '20:30' and clock.t < '21:00',
       '30 minutes. Get your reps in.', 'Reps by 9pm or today doesn''t count.', '/')
    ) as k(kind, due, title, body, url)
    where k.due
  )
  select c.user_id, c.kind, c.today, c.title, c.body, c.url
  from candidates c
  where not is_muted(c.user_id, c.kind)
    and not exists (select 1 from notification_log l
                    where l.user_id = c.user_id and l.kind = c.kind and l.for_date = c.today);
$$;
revoke all on function public.due_reminders(timestamptz) from public, anon, authenticated;
