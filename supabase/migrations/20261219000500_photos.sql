-- Profile photos. Each man uploads his own to the avatars bucket at <user_id>/<version>.jpg.
-- members.photo_v holds the version (a timestamp), so the app can build the URL and nothing else can be stored.
alter table public.members add column if not exists photo_v bigint check (photo_v is null or photo_v > 0);
grant update (photo_v) on public.members to authenticated; -- members_update policy: his own row, or an admin

-- Storage lives only on Supabase, not in the local test database.
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
  on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg'];

  drop policy if exists avatars_read on storage.objects;
  drop policy if exists avatars_insert_own on storage.objects;
  drop policy if exists avatars_delete_own_or_admin on storage.objects;

  create policy avatars_read on storage.objects for select to authenticated
    using (bucket_id = 'avatars');
  create policy avatars_insert_own on storage.objects for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  create policy avatars_delete_own_or_admin on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
end $$;
