-- The owner is called Super admin in the app. The Super admin can now change an
-- admin's email (fixes a typo in an invite, or hands the seat to someone else)
-- and remove any regular admin, whether they've signed in yet or not.
-- The Super admin can't be changed or removed here.

create or replace function public._admin_email(p_email text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := lower(btrim(coalesce(p_email, '')));
begin
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That doesn''t look like an email address.' using errcode = 'P0001';
  end if;
  return v;
end $$;

create or replace function public.require_super_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the Super admin can manage admins.' using errcode = '42501'; end if;
end $$;

create or replace function public.add_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_email text; v_user uuid;
begin
  perform require_super_admin();
  v_email := _admin_email(p_email);
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is not null then
    insert into admins (user_id) values (v_user) on conflict do nothing;
    return 'added';
  end if;
  insert into admin_invites (email) values (v_email) on conflict do nothing;
  return 'invited';
end $$;

create or replace function public.remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_super_admin();
  delete from admins where user_id = p_user and not is_owner;
end $$;

-- Removes a regular admin or a pending invite, by email.
create or replace function public.remove_admin_by_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform require_super_admin();
  if exists (select 1 from admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_email and a.is_owner)
     or exists (select 1 from admin_invites where email = v_email and is_owner) then
    raise exception 'The Super admin can''t be removed.' using errcode = 'P0001';
  end if;
  delete from admin_invites where email = v_email;
  delete from admins a using auth.users u where u.id = a.user_id and lower(u.email) = v_email and not a.is_owner;
end $$;

-- Swaps one regular admin (or invite) for another email, in one step.
create or replace function public.change_admin(p_old_email text, p_new_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_old text := lower(btrim(coalesce(p_old_email, ''))); v_new text;
begin
  perform require_super_admin();
  v_new := _admin_email(p_new_email);
  if not exists (select 1 from admin_invites where email = v_old)
     and not exists (select 1 from admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_old) then
    raise exception 'That admin isn''t on the list anymore.' using errcode = 'P0001';
  end if;
  if exists (select 1 from admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_old and a.is_owner)
     or exists (select 1 from admin_invites where email = v_old and is_owner) then
    raise exception 'The Super admin can''t be changed.' using errcode = 'P0001';
  end if;
  if v_new = v_old then return 'unchanged'; end if;
  if exists (select 1 from admin_invites where email = v_new)
     or exists (select 1 from admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_new) then
    raise exception '% is already an admin.', v_new using errcode = 'P0001';
  end if;
  perform remove_admin_by_email(v_old);
  return add_admin(v_new);
end $$;

revoke execute on function public._admin_email(text), public.require_super_admin(),
  public.remove_admin_by_email(text), public.change_admin(text, text) from public, anon;
grant execute on function public.remove_admin_by_email(text), public.change_admin(text, text) to authenticated;
-- Helpers are called from inside the security definer functions above.
revoke execute on function public._admin_email(text), public.require_super_admin() from authenticated;
