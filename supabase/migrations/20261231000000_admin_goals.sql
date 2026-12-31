-- Admins see every man's goal with his Day 0 number, so they can fix a goal from the roster.
create or replace function public.admin_goals()
returns table (user_id uuid, goal_type text, goal_target numeric, baseline numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return query
  select m.user_id, m.goal_type, m.goal_target, b.value
  from members m left join goal_tests b on b.user_id = m.user_id and b.week = 0
  where m.goal_type is not null;
end $$;

revoke execute on function public.admin_goals() from public, anon;
grant execute on function public.admin_goals() to authenticated;
