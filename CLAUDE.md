# Tempo — contributor guide

Read this first in any session. It is written so work can continue from this
folder with no earlier conversation. Deeper detail:

- [PRD.md](PRD.md) — what the product is, decisions, roadmap
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — data model, sync engine, how each feature works
- [docs/SETUP.md](docs/SETUP.md) — Supabase, push reminders, hosting, installing on devices
- [docs/DESIGN.md](docs/DESIGN.md) — UX principles the interface follows, and how to evaluate a change

## What it is

Tempo is a personal daily planner (work + life) for one person, with separate
accounts possible for others. It is a React PWA installed on Mac and iPhone.
There is no native app and no App Store build (decided: no paid Apple account).

It runs in two modes, chosen by environment variables at build time:

- **Local-only** (no `VITE_SUPABASE_*`): no sign-in, data in `localStorage`. This
  is what `npm run dev` and all tests use.
- **Synced** (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` set): email and
  password sign-in (accounts are created in the Supabase dashboard), offline-first sync through Supabase.

## Where it runs

- **Live:** https://tempo-orpin-theta.vercel.app (Vercel, Hobby plan, project
  `tempo` in the owner's personal Vercel workspace). The Vercel login is a
  different GitHub account from the repo owner's, but pushes to `main` do
  redeploy on their own (a Vercel status appears on the commit).
- **Backend:** Supabase project ref `iqusohiqaikhvfwgjykm`. Migrations 0001 to
  0004 are applied; 0005 (habit time slots and daily numbers) is applied; 0006 grants the push sender's service role read access (tables here get no default grants, so a new table the sender reads needs a grant to `service_role`); 0007 adds `timers` (the running timer's end time, for a push when the page is closed). Supabase's GitHub integration applies new files in
  `supabase/migrations/` within about a minute of a push to `main` (seen on
  2026-12-27 and 2026-12-28), even though its dashboard card says no repository
  is connected. After pushing a migration, confirm the table exists. Sign-ups are open with email confirmation off: people make their own account from the sign-in screen (`SignIn.tsx`, `account.ts`).
- **Repo:** public on GitHub.

## Working here

Start Claude Code **in this folder** (`~/personaldev/daily-organiser`), not in a
work repo: a session started elsewhere inherits that repo's hooks and can be
blocked from pushing.

- **Git identity:** this repo's local config commits as `Ryan King` with the
  GitHub noreply address of the personal account. Do not change it to a work
  address.
- **GitHub:** remote is `https://github.com/ryanking3/tempo` (public). The
  repo-local credential helper reads the `ryanking3` token from `gh`, so
  `git push` works while the work account stays the active `gh` account. For
  `gh` commands against this repo, prefix them:
  `GH_TOKEN=$(gh auth token --user ryanking3) gh …`. Do not run `gh auth switch`.
- **Never commit** `.env.local` or any key. The Supabase anon key and VAPID
  public key are public by design; the service-role key and VAPID private key
  are secrets and live only in Supabase function secrets.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`…).
  Commit or push only when asked.

## Commands

Requires Node 24.

| Command             | Does                                                    |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Dev server on port 5180, local-only unless `.env.local` is set |
| `npm run typecheck` | `tsc -b`                                                |
| `npm run lint`      | oxlint                                                  |
| `npm test`          | Vitest unit tests (`src/**/__tests__/*.test.ts`)        |
| `npm run test:e2e`  | Playwright, desktop + phone viewport, local-only mode   |
| `npm run build`     | Typecheck + production build to `dist/`                 |

**Done means verified.** Before saying a change works, run `typecheck`, `lint`,
`npm test` and, for anything visible, `npm run test:e2e`. Say which you ran.
First e2e run on a machine may need `npx playwright install chromium`.

## Layout

```
src/lib/          Logic with no React: the part that carries the tests
  types.ts        Row types, TABLES list (sync order)
  store.ts        Zustand store: data, dirty queue, settings, all write actions
  sync.ts         Pull/push/realtime against Supabase
  merge.ts        Last-write-wins merge, pull cursor
  parse.ts        Quick-capture parser (rule-based, not AI)
  speech.ts       Voice input: browser speech recognition, dictation clean-up
  day.ts          Which tasks belong to a day (planned / overdue / done)
  upcoming.ts     What lies ahead: overdue, next 7 days, later weeks, undated
  layout.ts       Timeline maths: snapping, overlap columns, next free slot
  recurrence.ts   Next date for a repeating task
  habits.ts       Streaks, week counts
  notes.ts        Note title, preview and search
  study.ts        Study mode: session planner, review dates, exam countdown and progress
  complete.ts     Completing a task with Undo (and the review offer in study mode)
  swipe.ts        Phone swipe on a task row: right completes, left moves to tomorrow
  week.ts         Weekly review totals
  trash.ts        Recently deleted tasks and notes (restore is in store.ts)
  search.ts       Search over tasks, blocks and notes; what counts as backlog
  touchDrag.ts    Press-and-hold drag and drop for touch
  reminders.ts    Which reminders are due now
  focus.ts        Timer store: start, pause, extend, breaks, rounds
  dial.ts         Timer dial geometry (angle to minutes, snapping)
  alarm.ts        Timer sound (Web Audio)
  useTimer.ts     Runs the timer for the app: ends it, rings, tab title, server row
  timerPush.ts    Writes the running timer's end time to the `timers` table
  timerBlock.ts   Draws a running timer as a calendar block (start, stretch, split, close)
  notify.ts, push.ts, useReminders.ts   Notifications
  ui.ts           UI state store (view, date, open dialogs) and shared hooks
  undo.ts         Toast store and `undoable()`, which wraps a change so it can be reversed
src/components/   Timeline, TaskRow, editors, dialogs, FocusBar, Timer*, DayHabits
src/views/        One file per nav destination
public/sw.js      Service worker: offline shell, push
supabase/migrations/   SQL, run in order
supabase/functions/send-reminders/   Push sender (Deno)
e2e/              Playwright specs
```

## Rules that keep it working

- **All writes go through the store** (`put` / `patch` / `remove`, or an action
  in `store.ts`). They stamp `updated_at` and queue the row for sync. Never
  mutate `data` directly and never call Supabase from a component.
- **Deletes are soft** (`deleted: true`). Read lists with `live(table)`.
- **Dates are local calendar strings** (`YYYY-MM-DD`) and times are minutes
  from local midnight. Use `src/lib/dates.ts`; never `toISOString()` for a day.
- **Adding a synced table or column** needs all of: the type and `TABLES` in
  `types.ts`, `emptyData()`, a new numbered migration (same columns, trigger,
  RLS and realtime as the others), and a default in `load()` in `store.ts` for
  rows saved before the column existed. See ARCHITECTURE → "Adding a table".
- **Settings in `store.ts` are per device** and never sync.
- **Study mode is opt-in** (`settings.studyMode`, off by default) and must stay
  additive: its data lives only in the `exams` and `studies` tables, study
  sessions are ordinary tasks, and with the setting off nothing of it shows.
  Do not add study columns to `tasks` or other existing tables.
- **Unit tests must not import `sync.ts`, `supabase.ts`, `push.ts` or `timerPush.ts`.** Vitest
  loads `.env.local`, so that would create a client for the real project and
  the run never exits. Keep the testable part pure (see `merge.ts`).
- **Logic goes in `src/lib` with a unit test**; components stay thin. Tests
  import production code, use `it.each` for tables of cases, and never
  re-implement the function under test.
- **Component files export only components** (oxlint enforces it); shared
  helpers go in `src/lib`.
- TypeScript is `erasableSyntaxOnly`: no enums, no constructor parameter
  properties.
- Styling is Tailwind v4. Shared classes (`btn`, `input`, `card`, `chip`,
  `label`, `section-title`) are in `src/index.css`. Every new screen must work
  at phone width and in dark mode.
- **Destructive or bulk changes go through `undoable()`** (`src/lib/undo.ts`) so
  the toast offers Undo, instead of a confirm dialog.
- **Nothing may shift the page under the pointer** when focus changes: a tap
  that starts while something collapses lands on the wrong control. Swap
  content in place (see the capture hints) or float it.
- Icons come from `src/components/Icon.tsx` only; add a path there rather than
  using an emoji or text glyph.
- New interactive elements get an accessible name; tests find things by role
  and label, with `data-testid` only for containers (`task-row`, `block`,
  `timeline`, `focus-bar`, `habit-row`…).

## Status

Built and covered by tests: week calendar, search, backlog on the day, the full
task form with time, notes, renaming in place, picking a time when blocking, quick capture (typed or by voice), inbox, Today with time-block
timeline, plan day, day review, upcoming, areas/projects, recurring tasks,
subtasks, Jira link, routines, habits with streaks, focus timer, drag to
reorder, reminders while the app is open, JSON export, PWA shell.

Confirmed by the owner on real devices (2026-12-28): sign-in, sync between Mac
and iPhone, the installed Home Screen app, and the voice button on the phone.
**Not yet confirmed on a real phone:** press-and-hold dragging (tasks, and
drawing a block), touch-dragging blocks, and the set-password screen.

Push reminders to a closed app are live (set up and seen on the owner's iPhone
2026-12-29): `push.ts` subscribes a device, `send-reminders` is deployed by the
GitHub integration and called every minute by `pg_cron`. Its secrets live in
the Supabase dashboard. Each device turns reminders on itself; see
docs/SETUP.md step 4.

Not built (stretch goals): calendar overlay, Jira API sync, Mac menu-bar shell,
placements. Also not built: weekly stats, AI capture.

What was asked for, what is built, the stretch goals and unchosen ideas are in
PRD.md → "Requested next".

Next steps: the features in PRD.md → "Requested next".
