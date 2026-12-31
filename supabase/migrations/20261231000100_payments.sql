-- The $100 is paid by PayPal outside the app. An admin marks each man paid once it arrives.
-- Only the man himself and the admins can see whether he has paid.
create table if not exists public.payments (
  user_id uuid primary key references public.members (user_id) on delete cascade,
  paid_at timestamptz not null default now(),
  marked_by uuid references auth.users (id) on delete set null
);
alter table public.payments enable row level security; -- no policies: only the functions below
revoke all on public.payments from public, anon, authenticated;

create or replace function public.my_payment() returns timestamptz
language sql stable security definer set search_path = public as $$
  select paid_at from payments where user_id = auth.uid();
$$;

create or replace function public.admin_payments()
returns table (user_id uuid, paid_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return query select p.user_id, p.paid_at from payments p;
end $$;

create or replace function public.set_paid(p_user uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if not exists (select 1 from members where user_id = p_user) then raise exception 'No such man.' using errcode = 'P0001'; end if;
  if p_paid then
    insert into payments (user_id, marked_by) values (p_user, auth.uid()) on conflict (user_id) do nothing;
  else
    delete from payments where user_id = p_user;
  end if;
end $$;

revoke execute on function public.my_payment(), public.admin_payments(), public.set_paid(uuid, boolean) from public, anon;
grant execute on function public.my_payment(), public.admin_payments(), public.set_paid(uuid, boolean) to authenticated;
