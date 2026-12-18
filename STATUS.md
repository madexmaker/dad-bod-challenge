# Build status

## Done
- Rules engine with tests (`src/lib/rules.ts`), SQL schema, privacy rules and tests (`supabase/`).
- All screens: sign-in, join, today, squad, leaderboards, me, settings, captain, admin.
- Resend: `mail.madexmaker.com` verified. From `The 42 <hello@mail.madexmaker.com>`, reply-to `dadbod@madexmaker.com`.
- Notifications (built and tested, not yet deployed):
  - `supabase/migrations/20261218000000_notifications.sql`: who's due which reminder, a queue for
    comment and squad notices, the Sunday recap data, and `claim_notifications()` so nothing sends twice.
    Tests in `supabase/tests/notifications.sql`.
  - `supabase/functions/notify/`: Edge Function. Push first, email through Resend if no device takes it.
    Recap is email only. Dead push subscriptions are removed.
  - `supabase/setup/schedule.sql`: pg_cron job that calls the function every minute.
  - App: Settings has a "Turn on notifications" switch; `public/push-sw.js` shows them.
- Decisions: one cohort, honor system, ESV via YouVersion, Pacific/Honolulu time zone,
  Super admin = Mario, admins = Mario and TJ Gorum, recap Sundays 5:00 pm.

## Live (as of 2026-12-18)
- Supabase project `the42` (ref `qrdpypcyxddtaijssywx`, us-west-2). Every migration in
  `supabase/migrations` is applied. Public values (also in `.env`, not committed):
  `VITE_SUPABASE_URL=https://qrdpypcyxddtaijssywx.supabase.co`,
  `VITE_SUPABASE_ANON_KEY=sb_publishable_dmI9HSlAWNCcVCbPpH5MRw_X0NC9twe`.
- `20261218000100_lock_down_grants.sql` removes Supabase's default anon grants and TRUNCATE.
  Any new function in `public` must revoke execute from public and anon itself.
- Day 1: Monday 2027-01-11, Pacific/Honolulu.
- Sign-in: email code through Resend SMTP, sender `hello@mail.madexmaker.com`.
- Reminders: `supabase/setup/schedule.sql` has run. pg_cron calls `notify` every minute with a
  secret held in Vault. `RESEND_API_KEY` is an Edge Function secret (Vault `resend_api_key` is
  the fallback). Test email and test iPhone push both delivered on 2026-12-18.
- Push keys: `notify` generated them on its first run; they live in Vault (`vapid_public_key`,
  `vapid_private_key`). The app reads the public key through `push_public_key()`.
- Hosting: Netlify builds `main`. Custom domain `dad-bod-challenge.madexmaker.com`
  (CNAME to `dad-bod-challenge.netlify.app` in Squarespace DNS). `notify` links there by default.

## Next
- Once the custom domain serves over https: make it Netlify's primary domain, set Supabase
  Auth Site URL to it, and re-add the app to Home Screens from the new address (a new address
  means a new sign-in and new notification permission on each phone).
- Logo: Mario is refining the mark; swap `public/logo.svg` and the icons when it's final.
