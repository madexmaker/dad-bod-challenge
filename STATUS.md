# Build status

## Done
- Rules engine with tests (`src/lib/rules.ts`), SQL schema, privacy rules and tests (`supabase/`).
- All screens: sign-in, join, today, squad, leaderboards, me, settings, captain, admin.
- Resend: `mail.madexmaker.com` verified. From `The 42 <hello@mail.madexmaker.com>`, reply-to `dadbod@madexmaker.com`.
- Decisions: one cohort, honor system, ESV via YouVersion, Pacific/Honolulu time zone,
  owner = Mario, admins = Mario and TJ Gorum, recap Sundays 5:00 pm.

## Next
1. Supabase project `the42` (West US): apply `supabase/migrations/*` in order.
2. Make the owner: run `insert into admin_invites (email, is_owner) values ('<owner email>', true);`
   before the owner first signs in. Then add TJ from the Admin screen.
3. Auth: email OTP (6-digit code), custom SMTP through Resend (smtp.resend.com, port 465,
   user `resend`, a sending-only Resend key), sender `hello@mail.madexmaker.com`.
   Email template must show `{{ .Token }}` (the code), not only a magic link.
4. Put the project URL and anon key in `.env` (see `.env.example`) and run the app against it.
5. Reminders: Supabase Edge Function on a 15-minute schedule (web push + Resend email fallback),
   honoring `notification_prefs.muted` and `notification_log`. Sunday 5 pm recap email.
6. Hosting: Netlify, custom domain `dad-bod-challenge.madexmaker.com` (CNAME added in Squarespace DNS).
