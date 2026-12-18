-- Notifications: who is due which reminder, and a queue for instant events.
--
-- The notify Edge Function runs every few minutes with the service role. It calls
-- claim_notifications(), which hands back everything due right now and marks it as
-- claimed in the same statement, so two overlapping runs never send the same thing.
--
-- Scheduled reminders (challenge time zone):
--   day1      6:00 am on Day 1
--   phase     6:00 am on Days 15 and 29
--   missed    7:00 am, after a missed day
--   nudge     6:00 pm, if today isn't hit yet
--   lastcall  8:30 pm, if today isn't hit yet (can't be muted)
--   recap     Sunday 5:00 pm, email only
-- Each fires once per man per day, any time inside its window, so a late or skipped
-- run still delivers. Instant events (comment, squad) go through notification_queue.

-- ============================================================ queue

create table public.notification_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('comment', 'squad')),
  title text not null,
  body text not null,
  url text not null default '/',
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index notification_queue_unclaimed on public.notification_queue (created_at) where claimed_at is null;
alter table public.notification_queue enable row level security;
revoke all on public.notification_queue from anon, authenticated;

create or replace function public.is_muted(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_kind <> 'lastcall' and coalesce(
    (select p_kind = any (muted) from notification_prefs where user_id = p_user), false);
$$;
revoke all on function public.is_muted(uuid, text) from public, anon, authenticated;

-- "{Name} commented on your check-in." Never for commenting on your own.
create or replace function public.comments_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.by_user = new.to_user or is_muted(new.to_user, 'comment') then return new; end if;
  select name into v_name from members where user_id = new.by_user;
  insert into notification_queue (user_id, kind, title, body, url)
  values (new.to_user, 'comment',
          coalesce(v_name, 'Someone') || ' commented on your check-in.',
          left(new.text, 140), '/squad');
  return new;
end $$;
create trigger comments_notify after insert on public.comments
for each row execute function public.comments_notify();

-- "You're in Squad {letter}. Meet your men."
create or replace function public.members_notify_squad() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.squad is null or new.squad is not distinct from old.squad
     or is_muted(new.user_id, 'squad') then
    return new;
  end if;
  insert into notification_queue (user_id, kind, title, body, url)
  values (new.user_id, 'squad', 'You''re in Squad ' || new.squad || '. Meet your men.',
          'Your squad is waiting. Say hello.', '/squad');
  return new;
end $$;
create trigger members_notify_squad after update of squad on public.members
for each row execute function public.members_notify_squad();

-- ============================================================ scheduled reminders

-- Everything due at p_now that hasn't been sent. Read-only; claim_notifications() sends.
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
       'Day 1. 25 push-ups. Let''s go.', 'Water is your only drink. Read John 1.', '/'),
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

-- Sunday 5 pm recap, once a week from the first Sunday after Day 1 to the first
-- Sunday after Day 42. Returns each man's numbers and his squad's standing.
create or replace function public.due_recaps(p_now timestamptz default now())
returns table (
  user_id uuid, for_date date, email text, name text, week int,
  hits int, misses int, streak int, total_reps int, out_of_the_money boolean,
  squad_label text, squad_rank int, squad_count int
)
language sql stable security definer set search_path = public as $$
  with clock as (
    select (p_now at time zone c.time_zone)::date as today,
           (p_now at time zone c.time_zone)::time as t,
           (p_now at time zone c.time_zone)::date - c.start_date + 1 as day
    from challenge c where c.start_date is not null
  ),
  standings as (
    -- Same scoring as leaderboard_squads(), without its signed-in check.
    select r.letter, coalesce(s.emoji || ' ', '') || coalesce(s.name, 'Squad ' || r.letter) as label,
           (rank() over (order by (coalesce(p.pts, 0) + coalesce(b.pts, 0))::numeric / r.men desc))::int as rnk,
           count(*) over ()::int as n
    from (select squad as letter, count(*)::int as men from members where squad is not null group by squad) r
    join squads s on s.letter = r.letter
    left join (select c.squad as letter, sum(checkin_points(c.fuel, c.word, c.counts, c.day))::int as pts
               from checkins c group by c.squad) p on p.letter = r.letter
    left join lateral (
      select count(*)::int * 5 as pts from (
        select c.date from checkins c join members m on m.user_id = c.user_id and m.squad = r.letter
        where c.squad = r.letter and c.counts group by c.date having count(*) = r.men) d
    ) b on true
  )
  select m.user_id, clock.today, i.email, m.name, least(ceil(clock.day / 7.0)::int, 6),
         st.hits, st.misses, st.streak, st.total_reps, st.out_of_the_money,
         sd.label, sd.rnk, sd.n
  from clock
  cross join members m
  join intake i on i.user_id = m.user_id
  join member_stats(p_now) st on st.user_id = m.user_id
  left join standings sd on sd.letter = m.squad
  where extract(isodow from clock.today) = 7
    and clock.t >= '17:00' and clock.t < '21:00'
    and clock.day between 2 and 48
    and not is_muted(m.user_id, 'recap')
    and not exists (select 1 from notification_log l
                    where l.user_id = m.user_id and l.kind = 'recap' and l.for_date = clock.today);
$$;
revoke all on function public.due_recaps(timestamptz) from public, anon, authenticated;

-- ============================================================ claiming

-- Everything to send right now: due reminders, due recaps and queued events.
-- Marks each one as sent in the same transaction. The caller sends what it gets.
create or replace function public.claim_notifications(p_now timestamptz default now())
returns table (user_id uuid, kind text, title text, body text, url text, email text, recap jsonb)
language plpgsql volatile security definer set search_path = public as $$
begin
  return query
  with r as (
    insert into notification_log (user_id, kind, for_date, sent_at)
    select d.user_id, d.kind, d.for_date, p_now from due_reminders(p_now) d
    on conflict do nothing
    returning notification_log.user_id, notification_log.kind, notification_log.for_date
  )
  select r.user_id, r.kind, d.title, d.body, d.url, i.email, null::jsonb
  from r
  join due_reminders(p_now) d on d.user_id = r.user_id and d.kind = r.kind
  left join intake i on i.user_id = r.user_id;

  return query
  with due as (select * from due_recaps(p_now)),
  r as (
    insert into notification_log (user_id, kind, for_date, sent_at)
    select due.user_id, 'recap', due.for_date, p_now from due
    on conflict do nothing
    returning notification_log.user_id
  )
  select due.user_id, 'recap'::text, 'Your week in The 42'::text, ''::text, '/'::text, due.email,
         jsonb_build_object('name', due.name, 'week', due.week, 'hits', due.hits, 'misses', due.misses,
                            'streak', due.streak, 'totalReps', due.total_reps,
                            'outOfTheMoney', due.out_of_the_money, 'squad', due.squad_label,
                            'squadRank', due.squad_rank, 'squadCount', due.squad_count)
  from due join r on r.user_id = due.user_id;

  return query
  with q as (
    update notification_queue nq set claimed_at = p_now
    where nq.id in (select id from notification_queue where claimed_at is null
                    order by created_at limit 500 for update skip locked)
    returning nq.user_id, nq.kind, nq.title, nq.body, nq.url
  )
  select q.user_id, q.kind, q.title, q.body, q.url, i.email, null::jsonb
  from q left join intake i on i.user_id = q.user_id;
end $$;
revoke all on function public.claim_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_notifications(timestamptz) to service_role;

-- Old queue rows aren't needed once sent.
create or replace function public.prune_notification_queue() returns void
language sql security definer set search_path = public as $$
  delete from notification_queue where claimed_at < now() - interval '7 days';
$$;
revoke all on function public.prune_notification_queue() from public, anon, authenticated;
grant execute on function public.prune_notification_queue() to service_role;

grant select, delete on public.push_subscriptions to service_role;
grant select on public.intake to service_role;
