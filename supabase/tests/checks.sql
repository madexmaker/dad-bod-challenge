-- SQL acceptance tests. Run with: npm run test:db
-- Day 1 is 2027-01-04 in Pacific/Honolulu (UTC-10).

\set QUIET on
set client_min_messages = notice;

create schema t;
create function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
-- Run a statement and require it to fail.
create function t.fails(stmt text, msg text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok (refused: %): %', sqlerrm, msg;
    return;
  end;
  raise exception 'FAIL (should have been refused): %', msg;
end $$;
-- Honolulu wall clock to timestamptz.
create function t.hst(d date, hh int, mm int default 0) returns timestamptz language sql immutable as $$
  select (d + make_time(hh, mm, 0)) at time zone 'Pacific/Honolulu';
$$;
create function t.uid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n, 12, '0'))::uuid;
$$;
grant usage on schema t to authenticated;
grant execute on all functions in schema t to authenticated;

-- Act as a signed-in user, or as the database owner.
create function t.as_user(n text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', t.uid(n)::text, false);
  execute 'set role authenticated';
end $$;
create function t.as_db() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
grant execute on function t.as_db() to authenticated;

-- ---------------------------------------------------------------- admins
insert into admin_invites (email, is_owner) values ('owner@example.test', true);
insert into auth.users values (t.uid('1'), 'owner@example.test');
select t.ok((select is_owner from admins where user_id = t.uid('1')), 'owner claims the owner invite on first sign-in');

select t.as_user('1');
select t.ok(add_admin('TJ@Example.test') = 'invited', 'owner invites TJ before he signs up');
select t.as_db();
insert into auth.users values (t.uid('2'), 'tj@example.test');
select t.ok(exists (select 1 from admins where user_id = t.uid('2') and not is_owner), 'TJ becomes an admin on sign-in');

select t.as_user('2');
select t.fails($$select add_admin('x@example.test')$$, 'only the owner adds admins');
select set_start_date('2027-01-04');
select t.as_db();
select t.ok((select start_date from challenge) = '2027-01-04', 'admin sets Day 1');

-- ---------------------------------------------------------------- men join
insert into auth.users select t.uid(n::text), 'man' || n || '@example.test' from generate_series(11, 19) n;

do $$
declare n int;
begin
  for n in 11..19 loop
    perform t.as_user(n::text);
    insert into members (user_id, name, church) values (t.uid(n::text), 'Man ' || n, 'Grace Church');
    insert into intake (user_id, email, age, weight) values (t.uid(n::text), 'man' || n || '@example.test', 40, 220);
    perform t.as_db();
  end loop;
end $$;
select t.ok((select count(*) from members) = 9, 'nine men joined without a squad');

select t.as_user('20');
select t.fails($$insert into members (user_id, name, church) values (t.uid('20'), 'x', 'y')$$, 'no auth user: no member row');
select t.as_db();

select t.as_user('11');
select t.fails($$update members set squad = 'A' where user_id = t.uid('11')$$, 'a man cannot change his own squad');
select t.fails($$select assign_squad(t.uid('11'), 'NEW')$$, 'a man cannot build squads');
select t.as_db();

-- ---------------------------------------------------------------- squads
select t.as_user('2');
select t.ok(assign_squad(t.uid('11'), 'NEW') = 'A', 'admin creates Squad A from the dropdown');
select assign_squad(t.uid(n::text), 'A') from generate_series(12, 15) n;
select t.fails($$select assign_squad(t.uid('16'), 'A')$$, 'a 6th man cannot join a full squad');
select t.ok(assign_squad(t.uid('16'), 'NEW') = 'B', 'next new squad is B');
select set_captain('A', t.uid('11'));
select t.fails($$select set_captain('A', t.uid('16'))$$, 'a Captain must be in the squad');
select t.as_db();

select t.as_user('16');
select t.fails($$select set_squad_name('Lone Wolves')$$, 'under 3 men: no naming');
select t.as_db();

select t.as_user('12');
select set_squad_name('Iron Men');
select set_squad_emoji('💪');
select t.fails($$select set_squad_emoji('🍕')$$, 'emoji must come from the list');
select t.as_db();
select t.ok((select name = 'Iron Men' and emoji = '💪' from squads where letter = 'A'), 'any member names the squad and picks its emoji at 3+');

select t.as_user('2');
select assign_squad(t.uid('17'), 'B');
select assign_squad(t.uid('18'), 'B');
select t.as_db();
select t.as_user('16');
select t.fails($$select set_squad_emoji('💪')$$, 'two squads cannot share the exact same emoji');
select set_squad_emoji('💪🏽');
select t.as_db();
select t.ok((select emoji from squads where letter = 'B') = '💪🏽', 'a different skin tone of the same emoji is allowed');

-- Empty squad clears name and emoji; its letter is reused.
select t.as_user('2');
select assign_squad(t.uid('19'), 'NEW'); -- C
select set_start_date('2027-01-04');
select t.as_db();
select t.ok((select letter from squads where letter = 'C') = 'C', 'Squad C created');
select t.as_user('2');
select assign_squad(t.uid('19'), null);
select t.ok(assign_squad(t.uid('19'), 'NEW') = 'C', 'an emptied letter is reused');
select t.as_db();

-- ---------------------------------------------------------------- check-ins
-- Before Day 1 and after Day 42 are refused.
select t.fails($$select _post_checkin(t.uid('11'), t.hst('2027-01-03', 9), '{"push":true}', '{}', false, null, null)$$, 'no check-ins before Day 1');
select t.fails($$select _post_checkin(t.uid('11'), t.hst('2027-02-15', 9), '{"push":true}', '{}', false, null, null)$$, 'no check-ins after Day 42');

-- Day 1: 8:59 pm counts, 9:01 pm does not.
select _post_checkin(t.uid('11'), t.hst('2027-01-04', 20, 59), '{"push":true,"sit":true}', '{"water":true,"sugar":true}', true, 'Locked', 'Let''s go');
select _post_checkin(t.uid('12'), t.hst('2027-01-04', 21, 1), '{"push":true}', '{}', false, 'Late', null);
select t.ok((select counts from checkins where user_id = t.uid('11') and date = '2027-01-04'), 'reps at 8:59 pm count');
select t.ok(not (select counts from checkins where user_id = t.uid('12') and date = '2027-01-04'), 'reps at 9:01 pm post but do not count');
select t.ok((select reps = '{"push":true}' and fuel = '{"water":true}' from checkins where user_id = t.uid('11') and date = '2027-01-04'),
  'only Day 1 keys are stored (push-ups, water)');

-- Uncheck and recheck keeps the original time while reps stay complete.
select _post_checkin(t.uid('13'), t.hst('2027-01-04', 8), '{"push":false}', '{}', false, null, null);
select _post_checkin(t.uid('13'), t.hst('2027-01-04', 8, 30), '{"push":true}', '{}', false, null, null);
select _post_checkin(t.uid('13'), t.hst('2027-01-04', 22), '{"push":true}', '{}', true, null, 'edited');
select t.ok((select reps_at = t.hst('2027-01-04', 8, 30) and counts from checkins where user_id = t.uid('13') and date = '2027-01-04'),
  'editing after 9 pm keeps the 8:30 am completion time');
select _post_checkin(t.uid('13'), t.hst('2027-01-04', 22, 30), '{"push":false}', '{}', false, null, null);
select _post_checkin(t.uid('13'), t.hst('2027-01-04', 22, 31), '{"push":true}', '{}', false, null, null);
select t.ok((select not counts from checkins where user_id = t.uid('13') and date = '2027-01-04'),
  'unchecking then rechecking after 9 pm loses the day');

-- Day 15 needs sit-ups too.
select _post_checkin(t.uid('14'), t.hst('2027-01-18', 7), '{"push":true}', '{}', false, null, null);
select t.ok((select day = 15 and not counts from checkins where user_id = t.uid('14') and date = '2027-01-18'), 'Day 15 without sit-ups does not count');

-- post_checkin uses today's date; the client never picks the date.
select t.ok(not exists (
  select 1 from pg_proc p where p.proname = 'post_checkin' and pg_get_function_arguments(p.oid) ilike '%date%'
), 'post_checkin takes no date argument (no backfilling)');
select t.as_user('11');
select t.fails($$select _post_checkin(t.uid('11'), now(), '{}', '{}', false, null, null)$$, 'clients cannot call the internal check-in function');
select t.fails($$insert into checkins (user_id, date, day) values (t.uid('11'), '2027-01-05', 2)$$, 'no direct inserts into checkins');
select t.as_db();

-- ---------------------------------------------------------------- privacy
select t.as_user('12'); -- squadmate of 11, not Captain
select t.ok((select count(*) from intake) = 1, 'a man sees only his own private stats');
select t.ok((select count(*) from checkins where user_id = t.uid('11')) = 0, 'squadmates cannot read raw check-ins');
select t.ok((select fuel is null and word is null and reps is not null and feel = 'Locked' from squad_feed('A') where user_id = t.uid('11')),
  'squad feed shows reps and the honest word, hides fuel and Word');
select t.ok((select fuel is not null from squad_feed('A') where user_id = t.uid('12')), 'a man sees his own fuel in the feed');
select t.ok((select misses is null from squad_board('A') where user_id = t.uid('11')), 'squadmates do not see each other''s miss counts');
select t.fails($$select admin_roster()$$, 'men cannot open the admin roster');
select t.as_db();

select t.as_user('11'); -- Captain of A
select t.ok((select fuel is not null from squad_feed('A') where user_id = t.uid('12')), 'the Captain sees his men''s fuel and Word');
select t.ok((select count(*) from checkins where squad = 'A') >= 3, 'the Captain reads his squad''s check-ins');
select t.ok((select count(*) from intake) = 1, 'the Captain does not see private stats');
select t.ok((select misses is not null from squad_board('A') where user_id = t.uid('12')), 'the Captain sees his men''s misses');
select t.as_db();

select t.as_user('16'); -- Squad B
select t.fails($$select * from squad_feed('A')$$, 'other squads cannot read Squad A''s feed');
select t.fails($$insert into comments (to_user, date, by_user, text, squad) values (t.uid('11'), '2027-01-04', t.uid('16'), 'hey', 'B')$$,
  'cannot comment on another squad''s check-in');
select t.as_db();

select t.as_user('12');
insert into comments (to_user, date, by_user, text, squad) values (t.uid('11'), '2027-01-04', t.uid('12'), 'Iron sharpens iron.', 'Z');
select t.ok((select squad from comments limit 1) = 'A', 'a comment takes the check-in''s squad');
select t.as_db();
select t.as_user('16');
select t.ok((select count(*) from comments) = 0, 'other squads cannot read the comment');
select t.as_db();

select t.as_user('2'); -- admin
select t.ok((select count(*) from intake) = 9, 'admins see every man''s private stats');
select t.ok((select count(*) from admin_roster() where email is not null) = 9, 'admin roster lists every email');
select t.as_db();

-- ---------------------------------------------------------------- stats
-- Man 15: hits Days 1, 2, 5. On Day 6, Days 3 and 4 are two misses in a row.
select _post_checkin(t.uid('15'), t.hst(d, 7), '{"push":true}', '{}', false, null, null)
from unnest(array['2027-01-04', '2027-01-05', '2027-01-08']::date[]) d;
select t.ok((select hits = 3 and misses = 2 and two_in_a_row and out_of_the_money and streak = 1
             from member_stats(t.hst('2027-01-09', 12)) where user_id = t.uid('15')),
  'two misses in a row flips to out of the money');
select t.ok((select misses = 0 and hits = 2 and streak = 2 and not hit_today
             from member_stats(t.hst('2027-01-06', 12)) where user_id = t.uid('15')),
  'today is never a miss until it ends; streak counts from yesterday');

-- Man 17: misses every other day through Day 13 (6 misses), then Day 15 makes 7.
select _post_checkin(t.uid('17'), t.hst('2027-01-04'::date + (d - 1), 7), '{"push":true,"sit":true}', '{}', false, null, null)
from generate_series(1, 15, 2) d;
select t.ok((select misses = 6 and not two_in_a_row and out_of_the_money from member_stats(t.hst('2027-01-16', 12)) where user_id = t.uid('17')),
  'misses every other day: never two in a row, but more than one a week, so out');
select t.ok((select misses = 7 and out_of_the_money from member_stats(t.hst('2027-01-18', 12)) where user_id = t.uid('17')),
  'a 7th miss flips to out of the money');

-- Points: man 11 on Day 1 = 1 posted + 3 hit + 1 water + 1 Word = 6.
select t.ok((select points = 6 from member_stats() where user_id = t.uid('11')), 'points: posted, hit, fuel and Word');

-- Leaderboards are open to every member but show totals only.
select t.as_user('16');
select t.ok((select count(*) from leaderboard_individuals()) = 9, 'individual leaderboard lists every man');
select t.ok((select count(*) from leaderboard_squads()) = 3, 'squad leaderboard lists every active squad');
select t.as_db();
select t.ok(not exists (
  select 1 from pg_proc p, unnest(p.proargnames) a
  where p.proname like 'leaderboard%' and a in ('fuel', 'word', 'reps')
), 'leaderboards never expose disciplines');


-- ---------------------------------------------------------------- join and context
insert into auth.users values (t.uid('40'), 'new@example.test');
select t.as_user('40');
select t.ok((select not is_member and not is_admin from my_context()), 'a new sign-in is not a member yet');
select t.fails($$select join_challenge('New Guy', 'new@example.test', 'Grace', 17, 200)$$, 'under 18 is refused');
select t.ok((select count(*) from members where user_id = t.uid('40')) = 0, 'a refused join leaves no half-made profile');
select join_challenge('New Guy', 'NEW@example.test', 'Grace', 35, 200, null, 'Pray with my kids daily');
select t.ok((select is_member and squad is null from my_context()), 'join creates the member without a squad');
select t.ok((select email = 'new@example.test' from intake where user_id = t.uid('40')), 'join stores private stats, email lowercased');
select t.fails($$select join_challenge('Again', 'new@example.test', 'Grace', 35, 200)$$, 'cannot join twice');
select t.as_db();
select t.as_user('11');
select t.ok((select is_captain and squad = 'A' and squad_men = 5 from my_context()), 'my_context knows the Captain and his squad');
select t.as_db();

\echo 'all SQL checks done'
