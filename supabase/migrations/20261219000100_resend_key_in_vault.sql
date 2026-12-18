-- The Resend key can live in Supabase Vault (name: resend_api_key) instead of an Edge
-- Function secret. Only the notify function (service role) can read it.
create or replace function public.notify_resend_key() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  return (select decrypted_secret from vault.decrypted_secrets where name = 'resend_api_key' limit 1);
end $$;
revoke execute on function public.notify_resend_key() from public, anon, authenticated;
grant execute on function public.notify_resend_key() to service_role;
