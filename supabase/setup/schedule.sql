-- Run once per Supabase project, after the migrations and after deploying the notify
-- function. Not a migration: it needs pg_cron, pg_net and Vault, and this project's URL.
-- Safe to run again.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The cron job and the function share a random secret that never leaves the database.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'notify_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
                                'notify_secret', 'Sent by the the42-notify cron job; checked by notify_secret_ok()');
  end if;
  if not exists (select 1 from vault.secrets where name = 'notify_url') then
    perform vault.create_secret('https://qrdpypcyxddtaijssywx.supabase.co/functions/v1/notify', 'notify_url');
  end if;
end $$;

-- The function (service role) asks the database whether the caller's secret is right.
create or replace function public.notify_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_secret, '') <> '' and exists (
    select 1 from vault.decrypted_secrets where name = 'notify_secret' and decrypted_secret = p_secret);
$$;
revoke execute on function public.notify_secret_ok(text) from public, anon, authenticated;
grant execute on function public.notify_secret_ok(text) to service_role;

-- Every minute: reminders fire inside their windows, comments arrive within a minute.
select cron.schedule('the42-notify', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$job$);

-- To stop it: select cron.unschedule('the42-notify');
