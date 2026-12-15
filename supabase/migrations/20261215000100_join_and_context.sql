-- Sign-up in one step, and a single call for what the app needs on launch.

-- Join the challenge: public profile and private intake together, or neither.
create or replace function public.join_challenge(
  p_name text, p_email text, p_church text, p_age int, p_weight numeric,
  p_body_fat numeric default null, p_goal text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then
    raise exception 'You''re already in.' using errcode = 'P0001';
  end if;
  insert into members (user_id, name, church, goal)
  values (auth.uid(), btrim(p_name), btrim(p_church), nullif(btrim(p_goal), ''));
  insert into intake (user_id, email, age, weight, body_fat)
  values (auth.uid(), lower(btrim(p_email)), p_age, p_weight, p_body_fat);
end $$;

-- Everything the app needs on launch for the signed-in user.
create or replace function public.my_context()
returns table (
  start_date date, time_zone text, today date,
  is_member boolean, is_admin boolean, is_owner boolean,
  squad text, squad_name text, squad_emoji text, squad_men int, is_captain boolean
)
language sql stable security definer set search_path = public as $$
  select c.start_date, c.time_zone, (now() at time zone c.time_zone)::date,
         m.user_id is not null, is_admin(), is_owner(),
         m.squad, s.name, s.emoji,
         (select count(*)::int from members x where x.squad = m.squad),
         coalesce(s.captain = auth.uid(), false)
  from challenge c
  left join members m on m.user_id = auth.uid()
  left join squads s on s.letter = m.squad;
$$;

-- Emoji already used by other squads, for the picker.
create or replace function public.taken_emojis()
returns table (letter text, emoji text)
language sql stable security definer set search_path = public as $$
  select s.letter, s.emoji from squads s
  where s.emoji is not null and exists (select 1 from members m where m.squad = s.letter);
$$;
