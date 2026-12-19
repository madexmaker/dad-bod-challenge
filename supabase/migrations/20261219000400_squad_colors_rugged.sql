-- Swap the pastel squad palette for a rugged one: ember, rust, brass, olive, forest, slate, navy, steel.
alter table public.squads drop constraint if exists squads_color_check;
update public.squads set color = case color
  when 'gold' then 'brass' when 'sky' then 'slate' when 'sage' then 'olive' when 'coral' then 'ember'
  when 'lilac' then 'navy' when 'sand' then 'rust' when 'teal' then 'forest' when 'rose' then 'rust' else color end
where color is not null;
alter table public.squads add constraint squads_color_check
  check (color is null or color in ('ember', 'rust', 'brass', 'olive', 'forest', 'slate', 'navy', 'steel'));
