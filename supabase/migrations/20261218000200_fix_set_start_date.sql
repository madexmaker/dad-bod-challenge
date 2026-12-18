-- Supabase refuses UPDATE without WHERE (safeupdate). The challenge table has one row.
create or replace function public.set_start_date(p_date date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  update challenge set start_date = p_date, updated_at = now() where id;
end $$;
revoke execute on function public.set_start_date(date) from public, anon;
grant execute on function public.set_start_date(date) to authenticated;
