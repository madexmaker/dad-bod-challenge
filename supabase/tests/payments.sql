-- Payments: admins mark men paid; a man sees only his own. User 1 is an admin; 11-15 are men.
\set QUIET on
set client_min_messages = notice;
select t.as_user('12');
select t.ok(my_payment() is null, 'not paid yet');
select t.fails($$select set_paid(t.uid('12'), true)$$, 'a man cannot mark himself paid');
select t.fails($$select * from admin_payments()$$, 'a man cannot see who has paid');
select t.fails($$select * from payments$$, 'nobody reads the table directly');
select t.as_user('1');
select set_paid(t.uid('12'), true);
select set_paid(t.uid('12'), true);
select t.ok((select count(*) = 1 from admin_payments()), 'an admin marks a man paid, once');
select t.as_user('12');
select t.ok(my_payment() is not null, 'he sees he has paid');
select t.as_user('13');
select t.ok(my_payment() is null, 'another man is still unpaid');
select t.as_user('1');
select set_paid(t.uid('12'), false);
select t.ok((select count(*) = 0 from admin_payments()), 'an admin can undo it');
select t.as_db();
