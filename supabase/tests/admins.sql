-- Super admin manages admins. Runs after checks.sql: user 1 is the Super admin, user 2 (TJ) an admin.

\set QUIET on
set client_min_messages = notice;

select t.as_user('1');
select t.ok(add_admin('  Pending@Example.test ') = 'invited', 'Super admin invites someone who hasn''t signed in');
select t.fails($$select add_admin('not an email')$$, 'a bad email is refused');
select t.ok(change_admin('pending@example.test', 'Fixed@Example.test') = 'invited', 'Super admin fixes a typo in an invite');
select t.as_db();
select t.ok(not exists (select 1 from admin_invites where email = 'pending@example.test')
            and exists (select 1 from admin_invites where email = 'fixed@example.test'), 'the old invite is gone, the new one stands');
select t.as_user('1');
select t.fails($$select change_admin('fixed@example.test', 'tj@example.test')$$, 'can''t change to someone already an admin');
select t.fails($$select change_admin('nobody@example.test', 'x@example.test')$$, 'can''t change someone not on the list');
select remove_admin_by_email('FIXED@example.test');
select t.as_db();
select t.ok(not exists (select 1 from admin_invites where email = 'fixed@example.test'), 'Super admin cancels an invite');
select t.as_user('1');

-- Hand TJ's seat to a man who has already signed in (man 11): takes effect at once.
select t.ok(change_admin('tj@example.test', 'man11@example.test') = 'added', 'changing to a signed-in man adds him now');
select t.as_db();
select t.ok(not exists (select 1 from admins where user_id = t.uid('2'))
            and exists (select 1 from admins where user_id = t.uid('11')), 'TJ is out, man 11 is in');
select t.as_user('1');
select t.fails($$select remove_admin_by_email('owner@example.test')$$, 'the Super admin can''t be removed');
select t.fails($$select change_admin('owner@example.test', 'y@example.test')$$, 'the Super admin can''t be changed');
select t.as_db();
select t.ok((select is_owner from admins where user_id = t.uid('1')), 'Super admin is still Super admin');

select t.as_user('11');
select t.fails($$select remove_admin_by_email('owner@example.test')$$, 'a regular admin can''t remove anyone');
select t.fails($$select change_admin('man11@example.test', 'z@example.test')$$, 'a regular admin can''t change admins');
select t.fails($$select add_admin('z@example.test')$$, 'a regular admin can''t add admins');
select t.as_db();

select t.as_user('1');
select remove_admin_by_email('man11@example.test');
select t.as_db();
select t.ok(not exists (select 1 from admins where user_id = t.uid('11')), 'Super admin removes a signed-in admin');
-- Put TJ back for anything that runs later.
select t.as_user('1');
select add_admin('tj@example.test');
select t.as_db();
