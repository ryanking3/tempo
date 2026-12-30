# Tempo

A daily planner for work and life: capture anything, plan today, and time-block
the day on a timeline. Runs as an installable web app (PWA) on Mac and iPhone.
See [PRD.md](PRD.md) for scope and roadmap, and [CLAUDE.md](CLAUDE.md) for how to work on it.

## Run it

Requires Node 24.

```bash
npm install
npm run dev
```

Without Supabase settings the app runs in **local-only mode**: no sign-in, data
kept in this browser's storage.

## Accounts, sync, hosting and push

Step-by-step in [docs/SETUP.md](docs/SETUP.md). In short: create a Supabase
project, run the two SQL files in `supabase/migrations/`, put the project URL
and anon key in `.env.local`, and deploy `dist/` to any HTTPS host.

The app is offline-first: every change is saved locally and queued, pushed when
online, and delivered to other devices over Supabase Realtime. How it works is
in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What is in it

- **Quick capture**, typed or by voice, with a one-line syntax (below) and an Inbox for triage
- **Today**: the day's tasks beside a time-block timeline; drag to move, resize
  and reorder
- **Plan day** and **Review**: pull work into a day, then roll over what is left
- **Routines and habits** with streaks and a 12-week history
- **Focus timer** that logs time on the task
- **Reminders** before each time block, plus morning and evening nudges
- Areas and projects, recurring tasks, subtasks, Jira links, JSON export

## Quick capture syntax

| Type                                   | Means                          |
| -------------------------------------- | ------------------------------ |
| `#work`                                | Area (prefix match)            |
| `today` `tomorrow` `fri` `next friday` `next week` `in 3 days` `5 jan` `2027-01-04` | Day to do it |
| `due fri` `by friday` `by the 5th`     | Due date                       |
| `at 14:30` `3pm` `noon` `2-4pm`        | Time block on the timeline (a range also sets the length) |
| `30m` `1h` `1h30m` `30 minutes` `an hour` | Estimate (and block length) |
| `p1` `p2` `p3`, or `!!!` `!!` `!`      | Priority, high to low          |
| `daily` `every weekday` `every monday` `weekly` `monthly` | Repeat      |
| `POD-123` or a Jira browse URL         | Jira link                      |

Press `n` or `/` to focus the capture box. Where the browser supports speech
recognition a mic button dictates into it: say “call dentist tomorrow at 3 pm
for 30 minutes”, check the result, press Enter.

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
