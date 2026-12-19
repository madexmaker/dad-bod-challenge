-- Google photo: copied from the sign-in record, Google URLs only. User 11 is a member.
\set QUIET on
set client_min_messages = notice;
select t.as_db();
alter table auth.users add column if not exists raw_user_meta_data jsonb;
update auth.users set raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/ACg8ocK_x1=s96-c"}' where id = t.uid('11');
select t.as_user('11');
select t.ok(sync_google_photo() = 'https://lh3.googleusercontent.com/a/ACg8ocK_x1=s96-c', 'a Google photo is copied');
select t.as_db();
select t.ok((select google_photo from members where user_id = t.uid('11')) like 'https://lh3.%', 'it lands on his member row');
update auth.users set raw_user_meta_data = '{"avatar_url":"https://evil.example.com/x.png"}' where id = t.uid('11');
select t.as_user('11');
select t.ok(sync_google_photo() is null, 'a URL that isn''t Google''s is dropped');
select t.as_db();
select t.ok((select google_photo from members where user_id = t.uid('11')) is null, 'and cleared from his row');
select t.fails($$update members set google_photo = 'https://evil.example.com/x.png' where user_id = t.uid('11')$$, 'the column itself refuses other URLs');
