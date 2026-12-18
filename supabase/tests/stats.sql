-- Global stats. Runs last and reuses checks.sql helpers. Day 1 is 2027-01-04.

\set QUIET on
set client_min_messages = notice;

insert into auth.users values (t.uid('90'), 'outsider@example.test');
select t.as_user('90');
select t.fails($$select global_stats()$$, 'a man who hasn''t joined can''t see the numbers');
select t.as_db();

create table t.g as select null::jsonb as v;
grant all on t.g to authenticated;
select t.as_user('11');
update t.g set v = global_stats(t.hst('2027-01-10', 12)) where true;
select t.as_db();

select t.ok((select (v->>'day')::int from t.g) = 7, 'stats know it''s Day 7');
select t.ok((select (v->>'men')::int from t.g) = (select count(*) from members), 'men counts every member');
select t.ok((select jsonb_array_length(v->'by_day') from t.g) = 7, 'one bar per day so far');
select t.ok((select (v->>'total_hits')::int from t.g)
            = (select count(*) from checkins where counts and day <= 7), 'total hits add up');
select t.ok((select sum((e->>'hit')::int) from t.g, jsonb_array_elements(v->'by_day') e)
            = (select count(*) from checkins where counts and day <= 7), 'daily bars add up to total hits');
select t.ok((select (v->>'total_reps')::int from t.g)
            = (select coalesce(sum(checkin_reps(reps, day)), 0) from checkins), 'total reps add up');
select t.ok((select (v->>'possible_hits')::int from t.g) = (select count(*) from members) * 6, 'possible hits are men times finished days');
select t.ok((select sum((e->>'men')::int) from t.g, jsonb_array_elements(v->'by_church') e)
            = (select count(*) from members), 'every man is in one church row');
select t.ok(not (select v::text from t.g) ~* '(weight|body_fat|age|email|@)', 'no private intake data in stats');

select t.as_user('90');
select t.fails($$select * from member_stats()$$, 'men still can''t read raw member stats');
select t.as_db();
\echo all stats checks done
