-- Run once in the Supabase SQL editor after deploying the notify function.
-- Replace the two placeholders first. Both values are stored in Vault, not in this file.
--   <project-ref>    from the project URL, https://<project-ref>.supabase.co
--   <notify-secret>  the same value given to: supabase secrets set NOTIFY_SECRET=...

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/notify', 'notify_url');
select vault.create_secret('<notify-secret>', 'notify_secret');

-- Every minute: reminders fire inside their windows, comments arrive within a minute.
select cron.schedule('the42-notify', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$$);

-- To stop it: select cron.unschedule('the42-notify');
