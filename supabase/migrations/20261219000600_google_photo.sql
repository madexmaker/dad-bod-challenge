-- Men who sign in with Google show their Google photo until they upload their own.
-- The URL is copied from the sign-in record by the server, never sent by the app, and must be Google's.
alter table public.members add column if not exists google_photo text
  check (google_photo is null or google_photo ~ '^https://lh[0-9]+\.googleusercontent\.com/[A-Za-z0-9/_=+.\-]+$');

create or replace function public.sync_google_photo() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_url text;
begin
  if auth.uid() is null then return null; end if;
  select u.raw_user_meta_data ->> 'avatar_url' into v_url from auth.users u where u.id = auth.uid();
  if v_url is null or v_url !~ '^https://lh[0-9]+\.googleusercontent\.com/[A-Za-z0-9/_=+.\-]+$' then
    v_url := null;
  end if;
  update members set google_photo = v_url where user_id = auth.uid() and google_photo is distinct from v_url;
  return v_url;
end $$;

revoke execute on function public.sync_google_photo() from public, anon;
grant execute on function public.sync_google_photo() to authenticated;
