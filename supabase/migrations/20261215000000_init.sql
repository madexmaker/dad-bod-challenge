-- The 42: initial schema, privacy rules and server-side game rules.
--
-- Roles
--   Owner    : one admin row with is_owner. Adds and removes admins.
--   Admin    : sets Day 1, builds squads, moves men, names Captains, sees all data.
--   Captain  : one per squad, one of its 5 men. Sees his squad's full check-ins.
--   Man      : checks in, sees his squad, comments in his squad.
--
-- Times are timestamptz. Dates are local calendar dates in the challenge's time zone.
-- Stats are always computed from check-ins; no running counts are stored.

create extension if not exists pgcrypto;

-- ============================================================ tables

create table public.challenge (
  id boolean primary key default true check (id),
  start_date date,
  time_zone text not null default 'Pacific/Honolulu',
  updated_at timestamptz not null default now()
);
insert into public.challenge default values;

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_owner boolean not null default false,
  added_at timestamptz not null default now()
);
create unique index admins_one_owner on public.admins (is_owner) where is_owner;

-- Admins named by email before they have signed in. Claimed on first sign-in.
create table public.admin_invites (
  email text primary key check (email = lower(email)),
  is_owner boolean not null default false,
  invited_at timestamptz not null default now()
);

create table public.squads (
  letter text primary key check (letter ~ '^[A-Z]$'),
  name text check (char_length(name) between 1 and 30),
  emoji text,
  captain uuid,
  created_at timestamptz not null default now()
);
-- No two squads share the exact same emoji. Enforced here, not only in the picker.
create unique index squads_emoji_unique on public.squads (emoji) where emoji is not null;

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  church text not null check (char_length(btrim(church)) between 1 and 60),
  squad text references public.squads (letter),
  goal text check (goal is null or char_length(goal) <= 80),
  joined_at timestamptz not null default now()
);
create index members_squad on public.members (squad);

alter table public.squads
  add constraint squads_captain_fk foreign key (captain) references public.members (user_id) on delete set null;

-- Private sign-up stats. Self and admins only.
create table public.intake (
  user_id uuid primary key references public.members (user_id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  age int not null check (age between 18 and 99),
  weight numeric(5, 1) not null check (weight between 80 and 600),
  body_fat numeric(4, 1) check (body_fat between 3 and 70),
  at timestamptz not null default now()
);

create table public.checkins (
  user_id uuid not null references public.members (user_id) on delete cascade,
  date date not null,
  day int not null check (day between 1 and 42),
  squad text, -- the man's squad when he first posted that day
  reps jsonb not null default '{}',
  fuel jsonb not null default '{}',
  word boolean not null default false,
  feel text check (feel is null or char_length(feel) <= 20),
  note text check (note is null or char_length(note) <= 280),
  reps_at timestamptz, -- when all required reps were first complete; null if incomplete
  counts boolean not null default false, -- the hit rule, decided from reps_at
  posted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
create index checkins_squad_date on public.checkins (squad, date desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  squad text not null,
  to_user uuid not null,
  date date not null,
  by_user uuid not null references public.members (user_id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 500),
  at timestamptz not null default now(),
  foreign key (to_user, date) references public.checkins (user_id, date) on delete cascade
);
create index comments_target on public.comments (to_user, date);

create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  muted text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Record of sent reminders so the scheduler never double-sends.
create table public.notification_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  for_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, for_date)
);

-- ============================================================ helpers

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid() and is_owner);
$$;

create or replace function public.my_squad() returns text
language sql stable security definer set search_path = public as $$
  select squad from members where user_id = auth.uid();
$$;

create or replace function public.is_captain_of(p_letter text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from squads s join members m on m.user_id = s.captain and m.squad = s.letter
    where s.letter = p_letter and s.captain = auth.uid()
  );
$$;

create or replace function public.challenge_today(p_now timestamptz default now()) returns date
language sql stable set search_path = public as $$
  select (p_now at time zone time_zone)::date from challenge;
$$;

-- Day number for today. Null until Day 1 is set.
create or replace function public.challenge_day(p_now timestamptz default now()) returns int
language sql stable set search_path = public as $$
  select (p_now at time zone time_zone)::date - start_date + 1 from challenge;
$$;

create or replace function public.required_reps(p_day int) returns text[]
language sql immutable as $$
  select case when p_day >= 29 then array['push','sit','squat']
              when p_day >= 15 then array['push','sit']
              else array['push'] end;
$$;

create or replace function public.active_fuel(p_day int) returns text[]
language sql immutable as $$
  select case when p_day >= 29 then array['water','sugar','protein']
              when p_day >= 15 then array['water','sugar']
              else array['water'] end;
$$;

create or replace function public.reps_complete(p_reps jsonb, p_day int) returns boolean
language sql immutable as $$
  select bool_and(coalesce((p_reps ->> k)::boolean, false)) from unnest(required_reps(p_day)) k;
$$;

create or replace function public.checkin_reps(p_reps jsonb, p_day int) returns int
language sql immutable as $$
  select 25 * count(*)::int from unnest(required_reps(p_day)) k where coalesce((p_reps ->> k)::boolean, false);
$$;

-- A man's own points for one check-in: 1 posted, 3 hit, 1 per active fuel rule kept, 1 Word.
create or replace function public.checkin_points(p_fuel jsonb, p_word boolean, p_counts boolean, p_day int) returns int
language sql immutable as $$
  select 1 + case when p_counts then 3 else 0 end
           + (select count(*)::int from unnest(active_fuel(p_day)) k where coalesce((p_fuel ->> k)::boolean, false))
           + case when p_word then 1 else 0 end;
$$;

create or replace function public.allowed_emojis() returns text[]
language sql immutable as $$
  select array['💪','💪🏻','💪🏼','💪🏽','💪🏾','💪🏿','👊','👊🏻','👊🏼','👊🏽','👊🏾','👊🏿','✊','✊🏻','✊🏼','✊🏽','✊🏾','✊🏿','🤜','🤜🏻','🤜🏼','🤜🏽','🤜🏾','🤜🏿','🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿','🤝','🤝🏻','🤝🏼','🤝🏽','🤝🏾','🤝🏿','👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿','❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','📕','📙','📗','📘','🦁','🐺','🦅','🐻','🦈','🐂','🦬','🐢','🔥','⚓','🛡️','⚔️','🏹','⛰️','🌋','🌊','🌺','🪨','👑','🗝️']::text[];
$$;

-- ============================================================ triggers

-- Only admins change a man's squad. Members join without one.
create or replace function public.members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- service role / SQL editor
  if tg_op = 'INSERT' and new.squad is not null and not is_admin() then
    raise exception 'Men join without a squad. Your Captain will place you.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.squad is distinct from old.squad and not is_admin() then
    raise exception 'Only an admin can move a man to another squad.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Cannot change user_id.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger members_guard before insert or update on public.members
for each row execute function public.members_guard();

-- 5 men max per squad. Locks the squad row so two admins can't overfill it at once.
create or replace function public.members_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.squad is null or (tg_op = 'UPDATE' and new.squad is not distinct from old.squad) then
    return new;
  end if;
  perform 1 from squads where letter = new.squad for update;
  select count(*) into n from members where squad = new.squad and user_id <> new.user_id;
  if n >= 5 then
    raise exception 'Squad % is full.', new.squad using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger members_capacity before insert or update of squad on public.members
for each row execute function public.members_capacity();

-- When a man leaves a squad: drop him as its Captain, and clear an emptied squad
-- so its letter, name and emoji are free again.
create or replace function public.members_after_move() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.squad is not null and new.squad is distinct from old.squad then
    update squads set captain = null where letter = old.squad and captain = old.user_id;
    if not exists (select 1 from members where squad = old.squad) then
      update squads set name = null, emoji = null, captain = null where letter = old.squad;
    end if;
  end if;
  return new;
end $$;
create trigger members_after_move after update of squad on public.members
for each row execute function public.members_after_move();

-- Comments take the squad of the check-in they're on. Keeps it even if men move later.
create or replace function public.comments_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select squad into new.squad from checkins where user_id = new.to_user and date = new.date;
  new.by_user := coalesce(auth.uid(), new.by_user);
  new.at := now();
  return new;
end $$;
create trigger comments_fill before insert on public.comments
for each row execute function public.comments_fill();

-- Claim admin invites when a user first signs in.
create or replace function public.claim_admin_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv admin_invites;
begin
  select * into inv from admin_invites where email = lower(new.email);
  if found then
    insert into admins (user_id, is_owner) values (new.id, inv.is_owner) on conflict (user_id) do nothing;
    delete from admin_invites where email = inv.email;
  end if;
  return new;
end $$;
create trigger on_auth_user_created_claim_admin after insert on auth.users
for each row execute function public.claim_admin_invite();

-- ============================================================ check-ins

-- Core of posting. Not callable by clients; post_checkin wraps it with now().
create or replace function public._post_checkin(
  p_user uuid, p_now timestamptz,
  p_reps jsonb, p_fuel jsonb, p_word boolean, p_feel text, p_note text
) returns public.checkins
language plpgsql security definer set search_path = public as $$
declare
  ch challenge;
  m members;
  v_today date;
  v_day int;
  v_reps jsonb;
  v_fuel jsonb;
  v_prev checkins;
  v_reps_at timestamptz;
  v_counts boolean;
  v_row checkins;
begin
  select * into m from members where user_id = p_user;
  if not found then raise exception 'Join the challenge first.' using errcode = '42501'; end if;

  select * into ch from challenge;
  if ch.start_date is null then raise exception 'Day 1 isn''t set yet.' using errcode = 'P0001'; end if;

  v_today := (p_now at time zone ch.time_zone)::date;
  v_day := v_today - ch.start_date + 1;
  if v_day < 1 then raise exception 'Almost time. Day 1 is %.', ch.start_date using errcode = 'P0001'; end if;
  if v_day > 42 then raise exception 'The 42 is done.' using errcode = 'P0001'; end if;

  -- Keep only the keys that apply today, as booleans.
  select coalesce(jsonb_object_agg(k, coalesce((p_reps ->> k)::boolean, false)), '{}')
    into v_reps from unnest(required_reps(v_day)) k;
  select coalesce(jsonb_object_agg(k, coalesce((p_fuel ->> k)::boolean, false)), '{}')
    into v_fuel from unnest(active_fuel(v_day)) k;

  select * into v_prev from checkins where user_id = p_user and date = v_today for update;

  -- Keep the first completion time as long as reps stay complete.
  if reps_complete(v_reps, v_day) then
    v_reps_at := coalesce(v_prev.reps_at, p_now);
  else
    v_reps_at := null;
  end if;

  v_counts := v_reps_at is not null
    and (v_reps_at at time zone ch.time_zone)::date = v_today
    and (v_reps_at at time zone ch.time_zone)::time < time '21:00';

  insert into checkins as c (user_id, date, day, squad, reps, fuel, word, feel, note, reps_at, counts, posted_at, updated_at)
  values (p_user, v_today, v_day, m.squad, v_reps, v_fuel, coalesce(p_word, false),
          nullif(btrim(p_feel), ''), nullif(btrim(p_note), ''), v_reps_at, v_counts, p_now, p_now)
  on conflict (user_id, date) do update set
    reps = excluded.reps, fuel = excluded.fuel, word = excluded.word,
    feel = excluded.feel, note = excluded.note,
    reps_at = excluded.reps_at, counts = excluded.counts, updated_at = excluded.updated_at
  returning * into v_row;
  return v_row;
end $$;
revoke all on function public._post_checkin(uuid, timestamptz, jsonb, jsonb, boolean, text, text) from public, anon, authenticated;

-- Post or update today's check-in. Today only, in the challenge's time zone.
create or replace function public.post_checkin(
  p_reps jsonb, p_fuel jsonb default '{}', p_word boolean default false,
  p_feel text default null, p_note text default null
) returns public.checkins
language sql security definer set search_path = public as $$
  select _post_checkin(auth.uid(), now(), p_reps, p_fuel, p_word, p_feel, p_note);
$$;

-- Squad feed. Squadmates see reps, the honest word and the note.
-- Fuel and Word show only to the man himself, his Captain and admins.
create or replace function public.squad_feed(p_letter text, p_limit int default 40)
returns table (
  user_id uuid, name text, date date, day int, reps jsonb, fuel jsonb, word boolean,
  feel text, note text, counts boolean, posted_at timestamptz, updated_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
declare full_view boolean;
begin
  if not (is_admin() or my_squad() = p_letter) then
    raise exception 'Not your squad.' using errcode = '42501';
  end if;
  full_view := is_admin() or is_captain_of(p_letter);
  return query
    select c.user_id, m.name, c.date, c.day, c.reps,
           case when full_view or c.user_id = auth.uid() then c.fuel end,
           case when full_view or c.user_id = auth.uid() then c.word end,
           c.feel, c.note, c.counts, c.posted_at, c.updated_at
    from checkins c join members m on m.user_id = c.user_id
    where c.squad = p_letter
    order by c.updated_at desc
    limit least(greatest(p_limit, 1), 200);
end $$;

-- ============================================================ stats

-- Per-man stats, computed from check-ins. Internal; wrappers below decide who sees what.
create or replace function public._member_stats(p_now timestamptz default now())
returns table (
  user_id uuid, hits int, misses int, streak int, total_reps int, points int,
  two_in_a_row boolean, out_of_the_money boolean, hit_today boolean, missed_yesterday boolean
)
language sql stable security definer set search_path = public as $$
  with td as (
    select coalesce((p_now at time zone time_zone)::date - start_date + 1, 0) as today from challenge
  ),
  grid as (
    select m.user_id, d as day, coalesce(c.counts, false) as hit
    from members m
    cross join generate_series(1, 42) d
    left join checkins c on c.user_id = m.user_id and c.day = d
  ),
  agg as (
    select g.user_id,
      count(*) filter (where g.hit and g.day <= td.today)::int as hits,
      count(*) filter (where not g.hit and g.day < td.today)::int as misses,
      bool_or(g.hit) filter (where g.day = td.today) as hit_today,
      bool_or(not g.hit) filter (where g.day = td.today - 1 and td.today <= 42) as missed_yesterday,
      td.today
    from grid g, td
    group by g.user_id, td.today
  ),
  anchor as (
    select a.*, least(case when coalesce(a.hit_today, false) then a.today else a.today - 1 end, 42) as anchor
    from agg a
  )
  select a.user_id, a.hits, a.misses,
    case when a.anchor < 1 then 0 else
      a.anchor - coalesce((select max(g.day) from grid g
                           where g.user_id = a.user_id and not g.hit and g.day <= a.anchor), 0)
    end as streak,
    coalesce((select sum(checkin_reps(c.reps, c.day)) from checkins c where c.user_id = a.user_id), 0)::int as total_reps,
    coalesce((select sum(checkin_points(c.fuel, c.word, c.counts, c.day)) from checkins c where c.user_id = a.user_id), 0)::int as points,
    exists (
      select 1 from grid g1 join grid g2 on g2.user_id = g1.user_id and g2.day = g1.day + 1
      where g1.user_id = a.user_id and not g1.hit and not g2.hit and g2.day < a.today
    ) as two_in_a_row,
    false as out_of_the_money,
    coalesce(a.hit_today, false),
    coalesce(a.missed_yesterday, false)
  from anchor a;
$$;
revoke all on function public._member_stats(timestamptz) from public, anon, authenticated;

create or replace function public.member_stats(p_now timestamptz default now())
returns table (
  user_id uuid, hits int, misses int, streak int, total_reps int, points int,
  two_in_a_row boolean, out_of_the_money boolean, hit_today boolean, missed_yesterday boolean
)
language sql stable security definer set search_path = public as $$
  select s.user_id, s.hits, s.misses, s.streak, s.total_reps, s.points, s.two_in_a_row,
         (s.two_in_a_row or s.misses > 6), s.hit_today, s.missed_yesterday
  from _member_stats(p_now) s;
$$;
revoke all on function public.member_stats(timestamptz) from public, anon, authenticated;

-- The caller's squad standings (or any squad, for admins).
create or replace function public.squad_board(p_letter text)
returns table (
  user_id uuid, name text, church text, goal text, is_captain boolean,
  hits int, streak int, hit_today boolean, out_of_the_money boolean,
  misses int, total_reps int
)
language plpgsql stable security definer set search_path = public as $$
declare full_view boolean;
begin
  if not (is_admin() or my_squad() = p_letter) then
    raise exception 'Not your squad.' using errcode = '42501';
  end if;
  full_view := is_admin() or is_captain_of(p_letter);
  return query
    select m.user_id, m.name, m.church, m.goal, (s.captain = m.user_id),
           st.hits, st.streak, st.hit_today, st.out_of_the_money,
           case when full_view or m.user_id = auth.uid() then st.misses end,
           case when full_view or m.user_id = auth.uid() then st.total_reps end
    from members m
    join squads s on s.letter = m.squad
    join member_stats() st on st.user_id = m.user_id
    where m.squad = p_letter
    order by st.hits desc, st.streak desc, m.name;
end $$;

-- Everyone's leaderboard. Totals only, never which disciplines earned them.
create or replace function public.leaderboard_individuals()
returns table (rank int, user_id uuid, name text, church text, squad text, points int, hits int, streak int)
language sql stable security definer set search_path = public as $$
  select (rank() over (order by st.points desc, st.hits desc, st.streak desc))::int,
         m.user_id, m.name, m.church, m.squad, st.points, st.hits, st.streak
  from members m join member_stats() st on st.user_id = m.user_id
  where auth.uid() is not null and exists (select 1 from members where user_id = auth.uid())
  order by 1, m.name;
$$;

-- Squad score = (members' check-in points under this squad + 5 for each date
-- every current member hit) / current number of men.
create or replace function public.leaderboard_squads()
returns table (rank int, letter text, name text, emoji text, men int, total int, score numeric)
language sql stable security definer set search_path = public as $$
  with roster as (
    select squad as letter, count(*)::int as men from members where squad is not null group by squad
  ),
  pts as (
    select c.squad as letter, sum(checkin_points(c.fuel, c.word, c.counts, c.day))::int as pts
    from checkins c join roster r on r.letter = c.squad group by c.squad
  ),
  bonus as (
    select r.letter, count(*)::int * 5 as pts
    from roster r
    join lateral (
      select c.date from checkins c
      join members m on m.user_id = c.user_id and m.squad = r.letter
      where c.squad = r.letter and c.counts
      group by c.date having count(*) = r.men
    ) full_days on true
    group by r.letter
  ),
  scored as (
    select r.letter, s.name, s.emoji, r.men,
           coalesce(p.pts, 0) + coalesce(b.pts, 0) as total
    from roster r join squads s on s.letter = r.letter
    left join pts p on p.letter = r.letter
    left join bonus b on b.letter = r.letter
  )
  select (rank() over (order by total::numeric / men desc))::int, letter, name, emoji, men, total,
         round(total::numeric / men, 1)
  from scored
  where auth.uid() is not null and exists (select 1 from members where user_id = auth.uid())
  order by 1, letter;
$$;

-- Admin roster: every man with private stats, squad and status.
create or replace function public.admin_roster()
returns table (
  user_id uuid, name text, church text, goal text, squad text, is_captain boolean, is_admin boolean,
  email text, age int, weight numeric, body_fat numeric, joined_at timestamptz,
  hits int, misses int, streak int, points int, out_of_the_money boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return query
    select m.user_id, m.name, m.church, m.goal, m.squad,
           exists (select 1 from squads s where s.captain = m.user_id),
           exists (select 1 from admins a where a.user_id = m.user_id),
           i.email, i.age, i.weight, i.body_fat, m.joined_at,
           st.hits, st.misses, st.streak, st.points, st.out_of_the_money
    from members m
    left join intake i on i.user_id = m.user_id
    join member_stats() st on st.user_id = m.user_id
    order by (m.squad is null) desc, m.squad, m.name;
end $$;

-- ============================================================ admin actions

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
end $$;

create or replace function public.set_start_date(p_date date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  update challenge set start_date = p_date, updated_at = now();
end $$;

-- Assign a man to a squad. p_letter = null unassigns; 'NEW' creates the next free squad.
-- Returns the squad letter he ends up in.
create or replace function public.assign_squad(p_user uuid, p_letter text) returns text
language plpgsql security definer set search_path = public as $$
declare v_letter text;
begin
  perform require_admin();
  if not exists (select 1 from members where user_id = p_user) then
    raise exception 'No such man.' using errcode = 'P0002';
  end if;

  if p_letter is null then
    update members set squad = null where user_id = p_user;
    return null;
  end if;

  if upper(p_letter) = 'NEW' then
    -- First letter with no members. Reusing a letter clears its old name and emoji.
    perform pg_advisory_xact_lock(hashtext('the42.new_squad'));
    select l into v_letter
    from unnest(string_to_array('A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z', ',')) l
    where not exists (select 1 from members where squad = l)
      and l is distinct from (select squad from members where user_id = p_user)
    order by l limit 1;
    if v_letter is null then raise exception 'All 26 squads are in use.' using errcode = 'P0001'; end if;
    insert into squads (letter) values (v_letter)
    on conflict (letter) do update set name = null, emoji = null, captain = null, created_at = now();
  else
    v_letter := upper(p_letter);
    if not exists (select 1 from squads s where s.letter = v_letter and exists (select 1 from members where squad = v_letter)) then
      raise exception 'Squad % doesn''t exist yet. Pick New squad.', v_letter using errcode = 'P0002';
    end if;
  end if;

  update members set squad = v_letter where user_id = p_user;
  return v_letter;
end $$;

-- Name a squad's Captain. He must be in that squad. Null clears it.
create or replace function public.set_captain(p_letter text, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if p_user is not null and not exists (select 1 from members where user_id = p_user and squad = p_letter) then
    raise exception 'A Captain has to be one of the squad''s men.' using errcode = 'P0001';
  end if;
  update squads set captain = p_user where letter = p_letter;
end $$;

-- Owner adds an admin by email. Takes effect now if they've signed in, else on first sign-in.
create or replace function public.add_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not is_owner() then raise exception 'Only the owner can add admins.' using errcode = '42501'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is not null then
    insert into admins (user_id) values (v_user) on conflict do nothing;
    return 'added';
  end if;
  insert into admin_invites (email) values (lower(btrim(p_email))) on conflict do nothing;
  return 'invited';
end $$;

create or replace function public.remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the owner can remove admins.' using errcode = '42501'; end if;
  delete from admins where user_id = p_user and not is_owner;
end $$;

create or replace function public.list_admins()
returns table (user_id uuid, email text, is_owner boolean, pending boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return query
    select a.user_id, u.email::text, a.is_owner, false from admins a join auth.users u on u.id = a.user_id
    union all
    select null, i.email, i.is_owner, true from admin_invites i
    order by 3 desc, 2;
end $$;

-- ============================================================ squad identity

-- Any member of a squad with 3+ men can name it (up to 30 characters).
create or replace function public.set_squad_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v_letter text; v_name text := nullif(btrim(p_name), '');
begin
  v_letter := my_squad();
  if v_letter is null then raise exception 'You''re not in a squad yet.' using errcode = 'P0001'; end if;
  if (select count(*) from members where squad = v_letter) < 3 then
    raise exception 'Naming unlocks at 3 men.' using errcode = 'P0001';
  end if;
  if v_name is not null and char_length(v_name) > 30 then
    raise exception 'Keep it to 30 characters.' using errcode = 'P0001';
  end if;
  update squads set name = v_name where letter = v_letter;
end $$;

-- Any member of a squad with 3+ men can pick its emoji. Unique across squads.
create or replace function public.set_squad_emoji(p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare v_letter text; v_owner text;
begin
  v_letter := my_squad();
  if v_letter is null then raise exception 'You''re not in a squad yet.' using errcode = 'P0001'; end if;
  if (select count(*) from members where squad = v_letter) < 3 then
    raise exception 'Your emoji unlocks at 3 men.' using errcode = 'P0001';
  end if;
  if p_emoji is not null and not (p_emoji = any (allowed_emojis())) then
    raise exception 'Pick an emoji from the list.' using errcode = 'P0001';
  end if;
  select letter into v_owner from squads where emoji = p_emoji and letter <> v_letter;
  if v_owner is not null then
    raise exception 'That one''s taken by Squad %.', v_owner using errcode = 'P0001';
  end if;
  update squads set emoji = p_emoji where letter = v_letter;
exception when unique_violation then
  raise exception 'Another squad just grabbed that one. Pick another.' using errcode = '23505';
end $$;

-- A man comments on check-ins posted in his own squad. Admins comment anywhere.
create or replace function public.can_comment_on(p_to uuid, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from checkins c where c.user_id = p_to and c.date = p_date and c.squad = my_squad()
  );
$$;

-- ============================================================ row-level security

alter table public.challenge enable row level security;
alter table public.admins enable row level security;
alter table public.admin_invites enable row level security;
alter table public.squads enable row level security;
alter table public.members enable row level security;
alter table public.intake enable row level security;
alter table public.checkins enable row level security;
alter table public.comments enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;

-- challenge: everyone signed in reads; admins write through set_start_date.
create policy challenge_read on public.challenge for select to authenticated using (true);

-- admins: you can see whether you're an admin; admins see the list.
create policy admins_read on public.admins for select to authenticated
  using (user_id = auth.uid() or is_admin());

-- squads: every member reads; writes go through functions.
create policy squads_read on public.squads for select to authenticated using (true);

-- members: public profile (name, church, squad, goal). Self inserts and edits; admins edit all.
create policy members_read on public.members for select to authenticated using (true);
create policy members_insert on public.members for insert to authenticated with check (user_id = auth.uid());
create policy members_update on public.members for update to authenticated
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());

-- intake: private. Self and admins only.
create policy intake_read on public.intake for select to authenticated using (user_id = auth.uid() or is_admin());
create policy intake_insert on public.intake for insert to authenticated with check (user_id = auth.uid() or is_admin());
create policy intake_update on public.intake for update to authenticated
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());

-- checkins: full rows for self, the squad's Captain and admins.
-- Squadmates read through squad_feed(), which hides fuel and Word. Writes only via post_checkin().
create policy checkins_read on public.checkins for select to authenticated
  using (user_id = auth.uid() or is_admin() or is_captain_of(squad));

-- comments: your squad's comments; admins see all. Comment on your own squad's check-ins.
create policy comments_read on public.comments for select to authenticated
  using (is_admin() or squad = my_squad());
create policy comments_insert on public.comments for insert to authenticated
  with check (
    by_user = auth.uid()
    and can_comment_on(to_user, date)
  );
create policy comments_delete on public.comments for delete to authenticated
  using (by_user = auth.uid() or is_admin());

-- notification settings and push subscriptions: self only.
create policy prefs_self on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_self on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Table privileges. RLS still applies on top.
grant select on public.challenge, public.admins, public.squads, public.members to authenticated;
grant insert, update on public.members to authenticated;
grant select, insert, update on public.intake to authenticated;
grant select on public.checkins to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant select, insert, update, delete on public.notification_prefs, public.push_subscriptions to authenticated;
revoke all on public.admin_invites, public.notification_log from anon, authenticated;

-- Members can't edit their own squad column directly even if a policy allowed it.
revoke update on public.members from authenticated;
grant update (name, church, goal) on public.members to authenticated;

-- Live comments and feed updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.comments, public.checkins;
  end if;
end $$;
