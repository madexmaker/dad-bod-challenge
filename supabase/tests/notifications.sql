-- Notification tests. Runs after checks.sql and reuses its helpers.
-- Day 1 is 2027-01-04 (a Monday) in Pacific/Honolulu.

\set QUIET on
set client_min_messages = notice;

create function t.due(n text, p_now timestamptz) returns text[] language sql as $$
  select coalesce(array_agg(kind order by kind), '{}') from due_reminders(p_now) where user_id = t.uid(n);
$$;

-- Three new men, put in one squad by the owner.
insert into auth.users values (t.uid('60'), 'n60@example.test'), (t.uid('61'), 'n61@example.test'),
                              (t.uid('62'), 'n62@example.test');
select t.as_user('60'); select join_challenge('Sixty', 'n60@example.test', 'Grace', 40, 210);
select t.as_db();       select t.as_user('61'); select join_challenge('Sixty-One', 'n61@example.test', 'Grace', 41, 220);
select t.as_db();       select t.as_user('62'); select join_challenge('Sixty-Two', 'n62@example.test', 'Grace', 42, 230);
select t.as_db();
delete from notification_queue;

select t.as_user('1');
select assign_squad(t.uid('60'), 'NEW');
select assign_squad(t.uid('61'), (select squad from members where user_id = t.uid('60')));
select t.as_db();
select t.ok((select count(*) from notification_queue where kind = 'squad' and user_id in (t.uid('60'), t.uid('61'))) = 2,
            'joining a squad queues "You''re in Squad"');
select t.ok((select title from notification_queue where user_id = t.uid('60')) like 'You''re in Squad _. Meet your men.',
            'squad message names the letter');
insert into notification_prefs (user_id, muted) values (t.uid('62'), '{squad,nudge,lastcall}');
select t.as_user('1');
select assign_squad(t.uid('62'), (select squad from members where user_id = t.uid('60')));
select t.as_db();
select t.ok(not exists (select 1 from notification_queue where user_id = t.uid('62')), 'a muted squad notice is not queued');

-- ---------------------------------------------------------------- scheduled
select t.ok(t.due('60', t.hst('2027-01-04', 5, 59)) = '{}', 'nothing before 6 am on Day 1');
select t.ok(t.due('60', t.hst('2027-01-04', 6, 0)) = '{day1}', 'Day 1 notice at 6:00 am');
select t.ok(t.due('60', t.hst('2027-01-04', 12, 0)) = '{}', 'Day 1 notice window closes at noon');
select t.ok(t.due('60', t.hst('2027-01-03', 18, 0)) = '{}', 'no nudge before Day 1');

select t.ok(t.due('60', t.hst('2027-01-05', 17, 59)) = '{}', 'no nudge before 6 pm');
select t.ok(t.due('60', t.hst('2027-01-05', 18, 0)) = '{nudge}', 'nudge at 6 pm if not hit');
select t.ok(t.due('60', t.hst('2027-01-05', 20, 30)) = '{lastcall}', 'last call at 8:30 pm');
select t.ok(t.due('60', t.hst('2027-01-05', 21, 0)) = '{}', 'nothing after 9 pm');
select t.ok(t.due('62', t.hst('2027-01-05', 18, 0)) = '{}', 'a muted nudge stays quiet');
select t.ok(t.due('62', t.hst('2027-01-05', 20, 45)) = '{lastcall}', 'last call ignores mute');

-- 61 hits Day 2 at noon: no nudge, no last call.
select _post_checkin(t.uid('61'), t.hst('2027-01-05', 12, 0), '{"push":true}', '{}', false, 'Good', null);
select t.ok(t.due('61', t.hst('2027-01-05', 18, 0)) = '{}', 'no nudge once today is hit');
select t.ok(t.due('61', t.hst('2027-01-05', 20, 30)) = '{}', 'no last call once today is hit');

-- Missed yesterday: 60 never posted Day 2, so on Day 3 at 7 am he hears about it. 61 hit it.
select t.ok(t.due('60', t.hst('2027-01-06', 6, 59)) = '{}', 'missed notice waits for 7 am');
select t.ok(t.due('60', t.hst('2027-01-06', 7, 0)) = '{missed}', 'missed yesterday at 7 am');
select t.ok(t.due('61', t.hst('2027-01-06', 7, 0)) = '{}', 'no missed notice after a hit');

select t.ok(t.due('61', t.hst('2027-01-18', 6, 0)) = '{phase}', 'phase up on Day 15');
select t.ok((select title from due_reminders(t.hst('2027-01-18', 6, 0)) where user_id = t.uid('61'))
            = 'Stakes just went up. Sit-ups join the stack.', 'Day 15 names sit-ups');
select t.ok((select title from due_reminders(t.hst('2027-02-01', 6, 0)) where user_id = t.uid('61'))
            = 'Stakes just went up. Squats join the stack.', 'Day 29 names squats');
select t.ok(t.due('61', t.hst('2027-02-15', 18, 0)) = '{}', 'nothing after Day 42');

-- ---------------------------------------------------------------- claiming
select t.ok((select count(*) from claim_notifications(t.hst('2027-01-05', 18, 5))
             where user_id = t.uid('60') and kind = 'nudge') = 1, 'claim hands out the nudge');
select t.ok((select count(*) from claim_notifications(t.hst('2027-01-05', 18, 20))
             where user_id = t.uid('60') and kind = 'nudge') = 0, 'a claimed nudge is never sent twice');
select t.ok((select count(*) from claim_notifications(t.hst('2027-01-05', 18, 20)) where kind = 'squad') = 0,
            'queued events are handed out once');
select t.ok(exists (select 1 from claim_notifications(t.hst('2027-01-05', 20, 31))
                    where user_id = t.uid('60') and kind = 'lastcall' and email = 'n60@example.test'),
            'last call still comes after a nudge, with the email for fallback');

-- ---------------------------------------------------------------- comments
select t.ok(not exists (select 1 from notification_queue where user_id = t.uid('61') and claimed_at is null), 'queue starts empty');
select t.as_user('60');
insert into comments (to_user, date, by_user, text)
  values (t.uid('61'), '2027-01-05', t.uid('60'), 'Lazarus got up. So did you.');
select t.as_db();
select t.ok((select title from notification_queue where user_id = t.uid('61') and kind = 'comment')
            = 'Sixty commented on your check-in.', 'a comment queues a notice for the man');
select t.as_user('61');
insert into comments (to_user, date, by_user, text) values (t.uid('61'), '2027-01-05', t.uid('61'), 'Thanks.');
select t.as_db();
select t.ok((select count(*) from notification_queue where user_id = t.uid('61') and kind = 'comment') = 1,
            'commenting on your own check-in sends nothing');

-- ---------------------------------------------------------------- recap
select t.ok(not exists (select 1 from due_recaps(t.hst('2027-01-10', 16, 59))), 'no recap before 5 pm Sunday');
select t.ok(not exists (select 1 from due_recaps(t.hst('2027-01-09', 17, 0))), 'no recap on Saturday');
select t.ok((select hits = 1 and week = 1 and squad_count >= 1 and email = 'n61@example.test'
             from due_recaps(t.hst('2027-01-10', 17, 0)) where user_id = t.uid('61')),
            'Sunday recap carries his numbers and squad standing');
select t.ok((select count(*) from claim_notifications(t.hst('2027-01-10', 17, 1))
             where kind = 'recap' and user_id = t.uid('61') and recap ->> 'hits' = '1') = 1, 'recap is claimed once');
select t.ok(not exists (select 1 from due_recaps(t.hst('2027-01-10', 18, 0)) where user_id = t.uid('61')),
            'recap sent once a week');

-- ---------------------------------------------------------------- privacy
select t.as_user('60');
select t.fails($$select * from claim_notifications()$$, 'men cannot claim notifications');
select t.fails($$select * from notification_queue$$, 'men cannot read the queue');
select t.fails($$select * from due_recaps()$$, 'men cannot read recaps');
select t.fails($$truncate checkins$$, 'men cannot truncate tables');
select t.fails($$truncate members cascade$$, 'men cannot truncate members');
select t.as_db();
select t.ok(not exists (
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and (grantee = 'anon' or privilege_type = 'TRUNCATE' and grantee = 'authenticated')
), 'no anon table grants and no truncate for signed-in users');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
), 'anon can call no functions');

\echo 'all notification checks done'
