# The 42

A 6-week men's fitness and faith challenge, built as a web app (installable to the Home Screen). The build spec is the source of truth; this repo implements it.

## Stack

- **Web app:** React + TypeScript + Vite, installable as a PWA.
- **Backend:** Supabase (Postgres, email-code sign-in, row-level security, scheduled jobs).
- **Hosting:** Netlify, on the `dad-bod-challenge` subdomain.
- **Email:** Resend (sign-in codes, reminder fallback, Sunday recap).

## Email

- **From:** `The 42 <hello@mail.madexmaker.com>` (domain verified in Resend)
- **Reply-to:** `dadbod@madexmaker.com` (a Google Workspace inbox)
- Set in `supabase/functions/_shared/email.ts`. Supabase sign-in emails use the same sender through Resend's SMTP.

## Layout

| Path | What |
|---|---|
| `src/content/program.ts` | Phases, reading plan (YouVersion ESV links), constants |
| `src/content/emoji.ts` | Squad emoji options |
| `src/lib/rules.ts` | Rules engine: days, the 9 pm hit rule, stats, the $100 rule, points |
| `supabase/migrations/` | Schema, privacy rules, check-in and admin functions, leaderboards |
| `supabase/functions/notify/` | Reminders, comment and squad notices, Sunday recap (push, then email) |
| `supabase/setup/schedule.sql` | Runs the notify function every minute |
| `supabase/tests/` | SQL acceptance tests against a throwaway local Postgres |

## Tests

```
npm test          # rules engine
npm run test:db   # database rules and privacy (needs a local Postgres install)
```

## Roles

- **Super admin** (`is_owner` in the database): adds, changes and removes admins and invites. Can't be changed or removed from the app.
- **Admins:** set Day 1, build squads, move men, name Captains, see everything.
- **Captain:** one per squad, one of its 5 men. Sees his squad's full check-ins, never private stats.
- **Men:** check in, see their squad, comment in their squad.

Squads name themselves and pick their emoji once they have 3 men.

## First-time setup

1. Create the Supabase project and run the migrations.
2. Before signing in for the first time, make yourself the Super admin in the Supabase SQL editor:
   ```sql
   insert into admin_invites (email, is_owner) values ('you@example.com', true);
   ```
   Your Super admin role is claimed when you first sign in. Then add other admins from the app.
3. Changing the squad emoji list: edit `src/content/emoji.ts`, run `node scripts/emoji-sql.mjs`, and put the output in a new migration that replaces `allowed_emojis()`.

## Logo

The mark is an interlocked 4 and 2, drawn from a sketch. `public/logo.svg` (gold strokes,
no background) is used on the opening screen, the sign-in page and the header.
`public/icon.svg`, `icon-192.png` and `icon-512.png` are the Home Screen icons: the same
mark on the dark ground. To change the mark, edit the three polylines in both SVGs, then
re-render the two PNGs at those exact sizes.
