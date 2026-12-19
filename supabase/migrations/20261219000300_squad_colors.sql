-- Admins give each squad a color. Shown on the squad's avatars, its name and the leaderboards.
alter table public.squads add column if not exists color text
  check (color is null or color in ('gold', 'sky', 'sage', 'coral', 'lilac', 'sand', 'teal', 'rose'));

create or replace function public.set_squad_color(p_letter text, p_color text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if not exists (select 1 from squads where letter = upper(p_letter)) then
    raise exception 'Squad % doesn''t exist.', p_letter using errcode = 'P0002';
  end if;
  update squads set color = nullif(btrim(p_color), '') where letter = upper(p_letter);
end $$;

revoke execute on function public.set_squad_color(text, text) from public, anon;
grant execute on function public.set_squad_color(text, text) to authenticated;
