-- Supabase gives anon and authenticated broad default grants on every new table and
-- function in public. TRUNCATE in particular ignores row-level security, so any
-- signed-in man could have emptied a table. Take back everything the app doesn't use.

-- Tables: anon gets nothing. Signed-in users keep only what the first migration granted.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Functions: anon calls nothing. Postgres grants execute to PUBLIC, which anon inherits,
-- so give signed-in users their own grant on what they can call today, then drop PUBLIC.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
  loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke execute on all functions in schema public from public, anon;
-- Trigger and internal helpers aren't for clients.
revoke execute on function
  public.members_guard(), public.members_capacity(), public.members_after_move(),
  public.comments_fill(), public.claim_admin_invite(), public.comments_notify(),
  public.members_notify_squad()
from public, authenticated;

-- Same for anything created later.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;
alter default privileges in schema public revoke execute on functions from anon;
-- Postgres still lets PUBLIC execute new functions by default. Every new function in a
-- later migration needs: revoke execute on function ... from public, anon; then grant
-- to authenticated or service_role as needed. The notification tests check anon has none.
