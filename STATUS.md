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

## Live
- Supabase project `the42` (ref `qrdpypcyxddtaijssywx`, us-west-2). All four migrations applied
  on 2026-12-18. URL and publishable key are in `.env` (not committed; public values):
  `VITE_SUPABASE_URL=https://qrdpypcyxddtaijssywx.supabase.co`,
  `VITE_SUPABASE_ANON_KEY=sb_publishable_dmI9HSlAWNCcVCbPpH5MRw_X0NC9twe`.
- `20261218000100_lock_down_grants.sql` removes Supabase's default anon grants and TRUNCATE.
  Any new function in `public` must revoke execute from public and anon itself.

- Edge Function `notify` deployed (v1, verify_jwt off; it checks NOTIFY_SECRET). Without VAPID keys it sends email only.

## Next
2. Make the Super admin: run `insert into admin_invites (email, is_owner) values ('<owner email>', true);`
   before the Super admin first signs in. Then add TJ from the Admin screen.
3. Auth: email OTP (6-digit code), custom SMTP through Resend (smtp.resend.com, port 465,
   user `resend`, a sending-only Resend key), sender `hello@mail.madexmaker.com`.
   Email template must show `{{ .Token }}` (the code), not only a magic link.
4. Put the project URL and anon key in `.env` (see `.env.example`) and run the app against it.
5. Turn on notifications:
   - Make web push keys: `npx web-push generate-vapid-keys`. Public key goes in `.env` as
     `VITE_VAPID_PUBLIC_KEY` (and Netlify's env). Both go in function secrets.
   - `supabase secrets set NOTIFY_SECRET=<random> RESEND_API_KEY=<sending-only key>
     VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... APP_URL=https://dad-bod-challenge.madexmaker.com`
   - `supabase functions deploy notify --no-verify-jwt` (it checks NOTIFY_SECRET itself).
   - Fill in and run `supabase/setup/schedule.sql` in the SQL editor.
6. Hosting: Netlify, custom domain `dad-bod-challenge.madexmaker.com` (CNAME added in Squarespace DNS).
