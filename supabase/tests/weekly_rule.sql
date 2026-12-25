-- One miss per week, never two in a row. Man 19 has no check-ins before this file. Day 1 is 2027-01-04.
\set QUIET on
set client_min_messages = notice;
select t.as_db();
delete from checkins where user_id = t.uid('19');

-- Misses Days 3 and 6: both in Week 1, not back to back.
select _post_checkin(t.uid('19'), t.hst('2027-01-04'::date + (d - 1), 7), '{"push":true}', '{}', false, null, null)
from generate_series(1, 7) d where d not in (3, 6);
select t.ok((select misses = 2 and not two_in_a_row and out_of_the_money from member_stats(t.hst('2027-01-11', 12)) where user_id = t.uid('19')),
  'two misses in one week flips to out of the money');
delete from checkins where user_id = t.uid('19');

-- One miss in each week, never back to back: Days 3, 10, 17, 24, 31, 38.
select _post_checkin(t.uid('19'), t.hst('2027-01-04'::date + (d - 1), 7), '{"push":true,"sit":true,"squat":true}', '{}', false, null, null)
from generate_series(1, 42) d where d not in (3, 10, 17, 24, 31, 38);
select t.ok((select hits = 36 and misses = 6 and not out_of_the_money and total_reps = 2520
             from member_stats(t.hst('2027-02-15', 12)) where user_id = t.uid('19')),
  'one miss a week for six weeks keeps the $100, with 2,520 reps');
delete from checkins where user_id = t.uid('19');

-- Sunday (Day 7) then Monday (Day 8): one miss in each week, but two in a row.
select _post_checkin(t.uid('19'), t.hst('2027-01-04'::date + (d - 1), 7), '{"push":true}', '{}', false, null, null)
from generate_series(1, 9) d where d not in (7, 8);
select t.ok((select two_in_a_row and out_of_the_money from member_stats(t.hst('2027-01-13', 12)) where user_id = t.uid('19')),
  'Sunday then Monday is two in a row, even across weeks');
delete from checkins where user_id = t.uid('19');
