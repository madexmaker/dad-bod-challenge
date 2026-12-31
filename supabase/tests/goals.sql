-- Baseline goals. Squad A: man 11 (captain) and 12-15. Squad B has man 16. User 1 is an admin.
\set QUIET on
set client_min_messages = notice;
select t.as_db();
create temp table saved_start as select start_date from challenge;
grant select on saved_start to authenticated;
create function t.set_day(n int) returns void language sql as $$
  update challenge set start_date = (now() at time zone time_zone)::date - (n - 1);
$$;

-- Before Day 1: choose a goal.
select t.set_day(-3);
select t.as_user('12');
select t.fails($$select set_goal('weight', 4, 220)$$, 'a weight goal under 6 lb is refused');
select t.fails($$select set_goal('pushups', 15, 2000)$$, 'a silly Day 0 number is refused');
select set_goal('weight', 10, 220);
select set_goal('weight', 8, 221);
select t.ok((select count(*) = 1 and min(value) = 221 from my_goal_tests()), 'he can change it before Day 1');
select t.as_user('13');
select set_goal('pushups', 12, 30);
select t.as_user('11');
select set_goal('mile', 90, 600);

-- Day 1: locked.
select t.as_db(); select t.set_day(1);
select t.as_user('12');
select t.fails($$select set_goal('pushups', 10, 25)$$, 'goals lock on Day 1');
select t.fails($$select log_goal_test(218)$$, 'no goal test on a weekday');

-- Day 7: weekly test, squad sees it, weight as pounds lost only.
select t.as_db(); select t.set_day(7);
select t.as_user('12');
select t.ok(log_goal_test(218) = 1, 'Sunday of Week 1 logs week 1');
select t.as_user('13');
select log_goal_test(36);
select t.as_user('14');
select t.ok((select gain = 3 and value is null from squad_goals('A') where user_id = t.uid('12') and week = 1),
  'squad sees pounds lost, not his weight');
select t.ok((select gain = 6 and value = 36 from squad_goals('A') where user_id = t.uid('13') and week = 1),
  'squad sees push-up counts');
select t.as_user('16');
select t.fails($$select * from squad_goals('A')$$, 'another squad cannot see them');
select t.fails($$select * from goal_tests$$, 'nobody reads the table directly');

-- Day 42: final test, captain confirms, final board.
select t.as_db(); select t.set_day(42);
select t.as_user('12'); select log_goal_test(212);
select t.as_user('13'); select log_goal_test(40);
select t.as_user('11'); select log_goal_test(540);
select t.as_user('12');
select t.fails($$select confirm_goal_test(t.uid('13'))$$, 'a man cannot confirm another man');
select t.ok((select count(*) = 0 from final_goal_board()), 'nothing on the final board until confirmed');
select t.as_user('11');
select confirm_goal_test(t.uid('12'));
select confirm_goal_test(t.uid('13'));
select t.fails($$select confirm_goal_test(t.uid('11'))$$, 'a captain cannot confirm himself');
select t.as_user('1');
select confirm_goal_test(t.uid('11'));
select t.as_user('12');
select t.fails($$select log_goal_test(200)$$, 'a confirmed final result is locked');
select t.ok((select gain = 9 and met from final_goal_board() where user_id = t.uid('12')), '9 lb lost meets an 8 lb goal');
select t.ok((select gain = 10 and not met and not kept_100 from final_goal_board() where user_id = t.uid('13')), '10 more push-ups misses a 12 goal');
select t.ok((select gain = 60 and not met from final_goal_board() where user_id = t.uid('11')), '60 seconds off misses a 90-second goal');

select t.as_db();
update challenge set start_date = (select start_date from saved_start);
delete from goal_tests; update members set goal_type = null, goal_target = null;
drop function t.set_day(int);

-- Admins read and fix goals.
select t.as_user('12');
select t.fails($$select * from admin_goals()$$, 'a man cannot list everyone''s goals');
select t.fails($$select admin_set_goal(t.uid('13'), 'weight', 8, 200)$$, 'a man cannot fix another man''s goal');
select t.as_user('1');
select admin_set_goal(t.uid('13'), 'mile', 90, 620);
select t.ok((select goal_type = 'mile' and goal_target = 90 and baseline = 620 from admin_goals() where user_id = t.uid('13')),
  'an admin fixes a goal and its Day 0 number');
select t.as_db();
delete from goal_tests; update members set goal_type = null, goal_target = null;
