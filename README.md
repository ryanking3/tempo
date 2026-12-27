# Tempo

A daily planner for work and life: capture anything, plan today, and time-block
the day on a timeline. Runs as an installable web app (PWA) on Mac and iPhone.
See [PRD.md](PRD.md) for scope and roadmap.

## Run it

Requires Node 24.

```bash
npm install
npm run dev
```

Without Supabase settings the app runs in **local-only mode**: no sign-in, data
kept in this browser's storage.

## Turn on accounts and sync

1. Create a project at [supabase.com](https://supabase.com) (free tier).
2. SQL Editor → paste and run `supabase/migrations/0001_init.sql`.
3. Authentication → Sign In / Providers → turn **off** "Allow new users to sign up".
   Add each person under Authentication → Users → Add user (this is the allowlist).
4. Authentication → Emails → Magic Link template: include the code, for example
   `Your Tempo code: {{ .Token }}`. The installed iPhone app signs in with the
   code, because a link opens in Safari instead of the app.
5. Authentication → URL Configuration: set the Site URL to where the app is hosted.
6. Copy `.env.example` to `.env.local` and fill in the project URL and anon key
   (Project Settings → API).

Data already captured in local-only mode is uploaded on first sign-in.

### How sync works

The app is offline-first. Every change is saved locally and queued; the queue is
pushed when online, and other devices receive it over Supabase Realtime. Conflicts
resolve per row by latest `updated_at`. Deletes are soft. Row Level Security
limits every row to its owner.

## Quick capture syntax

| Type                                   | Means                          |
| -------------------------------------- | ------------------------------ |
| `#work`                                | Area (prefix match)            |
| `today` `tomorrow` `fri` `next week` `in 3 days` `2027-01-04` | Day to do it |
| `due fri`                              | Due date                       |
| `at 14:30` `at 3pm`                    | Time block on the timeline     |
| `30m` `1h` `1h30m`                     | Estimate (and block length)    |
| `p1` `p2` `p3`                         | Priority, high to low          |
| `daily` `every weekday` `weekly` `monthly` | Repeat                     |
| `POD-123` or a Jira browse URL         | Jira link                      |

Press `n` or `/` to focus the capture box.

## Scripts

| Command             | Does                                    |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Dev server                              |
| `npm run build`     | Typecheck and production build          |
| `npm test`          | Unit tests (Vitest)                     |
| `npm run test:e2e`  | Browser tests (Playwright, local mode)  |
| `npm run lint`      | oxlint                                  |
| `npm run typecheck` | TypeScript                              |

## Install as an app

- **iPhone:** open the site in Safari → Share → Add to Home Screen.
- **Mac:** Safari → File → Add to Dock, or Chrome → Install.

Installing needs the app served over HTTPS (any static host: Vercel, Cloudflare
Pages, Netlify). Build output is `dist/`.
