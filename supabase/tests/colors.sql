-- Squad colors: admins only. Runs after the other tests: user 1 is the Super admin.
\set QUIET on
set client_min_messages = notice;

select t.as_db();
insert into squads (letter) values ('Q') on conflict do nothing;
select t.as_user('1');
select set_squad_color('q', 'olive');
select t.as_db();
select t.ok((select color from squads where letter = 'Q') = 'olive', 'an admin sets a squad color');
select t.as_user('1');
select t.fails($$select set_squad_color('Q', 'purple-ish')$$, 'a color outside the palette is refused');
select t.fails($$select set_squad_color('Z', 'brass')$$, 'a squad that doesn''t exist is refused');
select set_squad_color('Q', null);
select t.as_db();
select t.ok((select color from squads where letter = 'Q') is null, 'an admin clears a squad color');
select t.as_user('12');
select t.fails($$select set_squad_color('Q', 'brass')$$, 'a man who isn''t an admin can''t set colors');
select t.as_db();
delete from squads where letter = 'Q';
