# Tempo — PRD (v0.3)

_Last updated 2026-12-27._

## 1. Summary

A personal daily organisation app covering work and life in one place: capture
anything quickly, plan today, stay on track through the day, and keep routines
going. Runs on Mac and iPhone with cloud sync. Built for one person first, with
accounts from day one so a second person (partner) can sign up and use it too.

## 2. Problem

Tasks live in too many places (work tickets, notes, head, messages). There is no
single view of "what am I doing today", things captured in passing get lost, and
routines slip because nothing prompts them.

## 3. Goals

1. One trusted inbox: capturing a thought takes under 5 seconds on either device.
2. A daily plan I actually open every morning and check through the day.
3. Work and personal items in one view, filterable by area.
4. Habits and routines tracked alongside tasks, not in a separate app.
5. Works on Mac and iPhone, in sync within a few seconds.

## 4. Non-goals (v1)

- Team collaboration, assignment, comments, shared lists between accounts.
- Calendar replacement (read-only calendar overlay comes later).
- Jira/GitHub/Slack API integrations (a task can carry a Jira link; see P0).
- Native iOS/App Store app (no paid Apple Developer account). PWA only.
- Android, Windows.
- Public release, billing, onboarding flows.

## 5. Users

- **Primary:** me. Software engineer, Mac + iPhone, mixes work and personal tasks.
- **Secondary:** partner. Own account, own data, nothing shared.

Sign-up is open: anyone with the link can make an account (changed 2026-12-30; it was invite-only).

## 6. Core concepts

| Concept     | Description                                                              |
| ----------- | ------------------------------------------------------------------------ |
| Task        | Title, notes, area, optional project, due date, scheduled day, priority, estimate, subtasks, optional Jira link |
| Area        | Top-level bucket: Work, Personal, Home, Health… user-defined, colour-coded |
| Project     | Optional grouping of tasks inside an area                                |
| Inbox       | Uncategorised captured items awaiting triage                             |
| Day plan    | Tasks chosen for a given day, placed as time blocks on a timeline        |
| Time block  | A start time and duration on a day, holding a task or a free-form label  |
| Routine     | Recurring checklist (e.g. morning, evening, weekly reset)                |
| Habit       | Recurring yes/no or count item with a streak                             |
| Review      | End-of-day and weekly prompts: what got done, what rolls over            |

## 7. Features

Phases are a build order, not gates: any feature can be pulled forward when it
is wanted.

### P0 — MVP

- **Time-blocked day**: day timeline next to the task list. Drag a task onto the
  timeline to block it, drag to move, resize to change duration. Free-form blocks
  (lunch, gym, meetings). A "now" line, and unscheduled tasks stay in a side list.
- **Jira link**: paste a Jira URL or key (`POD-123`) on a task; it shows as a chip
  that opens the ticket. Keys typed in quick capture are detected automatically.

- **Quick capture**: single input, always one keystroke/tap away. Natural-language
  parsing for date and area (`call dentist tomorrow #personal`).
- **Inbox + triage**: assign area/project/date, or delete, with keyboard shortcuts.
- **Today view**: the home screen. Today's planned tasks, overdue items, today's
  routines and habits. Drag to reorder. Area filter toggle (All / Work / Personal…).
- **Plan my day**: morning flow that pulls from overdue, due today, and backlog
  into today's list.
- **Tasks**: CRUD, subtasks, due date, scheduled date, priority, recurring tasks.
- **Areas and projects**: create, colour, archive.
- **Upcoming view**: next 7 days.
- **Accounts and sync**: email and password sign-in, per-user data isolation, live
  sync across devices.
- **Installable on Mac and iPhone** (PWA).

### P1 — Staying on track

- **Reminders / push notifications** (time-based, plus morning plan and evening
  review nudges).
- **Routines**: morning/evening checklists that reset daily.
- **Habits**: daily/weekly targets, streaks, simple history heatmap.
- **End-of-day review**: mark done, roll over or reschedule the rest.
- **Focus timer**: pomodoro attached to a task, logs time spent.
- **Offline support**: read and write offline, sync on reconnect.

### P2 — Later

- Read-only calendar overlay on the timeline (Google/iCloud).
- Weekly review and stats (completion rate, time per area, planned vs actual).
- Mac menu-bar shell with a global quick-capture hotkey (Tauri; no paid Apple
  account needed for personal use).
- Jira API sync (ticket title/status), GitHub, email-to-inbox.

## 8. Platform approach

**Decision: one TypeScript web app, shipped as a PWA on both devices.**

| Device | How it is installed                                              |
| ------ | ---------------------------------------------------------------- |
| Mac    | PWA installed to the Dock (Safari "Add to Dock" or Chrome)        |
| iPhone | PWA added to the Home Screen; push notifications work on iOS 16.4+ |

Why: one codebase, no App Store and no $99/yr Apple Developer account.

Known PWA limits on iOS, accepted: no home-screen widgets, no Siri/Shortcuts,
push only once the app is added to the Home Screen.

Alternatives rejected:

- **SwiftUI (iOS + macOS) with CloudKit** — best native feel and widgets, free
  sync, but a new language/toolchain and needs the paid developer account.
- **React Native / Expo** — good iOS app, but desktop is a second-class target.

## 9. Proposed stack

- **Frontend:** React + TypeScript + Vite, Tailwind, TanStack Query, dnd-kit.
- **Backend:** Supabase — Postgres, Auth (email + password), Realtime, Row Level Security.
- **Hosting:** Vercel or Cloudflare Pages (free tier).
- **Push:** Web Push via a Supabase Edge Function + scheduled job.
- **Tests:** Vitest for logic, Playwright for core flows.

## 10. Multi-user design

Cheap if done from the start, painful to retrofit:

- Every table has `user_id`; Row Level Security restricts rows to their owner.
- Sign-up is open, without email confirmation (2026-12-30).
- No sharing between accounts.

## 11. Non-functional requirements

- Capture to saved: < 5 s including opening the app; UI responds optimistically.
- Sync latency between devices: < 3 s when online.
- Data export to JSON/Markdown at any time.
- Light and dark themes; full keyboard navigation on desktop.
- No third-party analytics.

## 12. Success criteria (personal)

- Used every day for 30 consecutive days.
- Replaces current notes/reminders apps for task tracking.
- Inbox reaches zero at least 5 days a week.
- Partner signs up and is still using it after 2 weeks.

## 13. Milestones

| #  | Milestone              | Scope                                                        |
| -- | ---------------------- | ------------------------------------------------------------ |
| M0 | Skeleton               | Repo, Supabase project, auth, deploy pipeline, PWA manifest  |
| M1 | Capture + Today        | Tasks, areas, inbox, Today view, quick capture               |
| M2 | Planning               | Time-block timeline, plan-my-day, Upcoming, recurring tasks, projects, Jira link |
| M3 | On track               | Push reminders, routines, habits, end-of-day review          |
| M4 | Polish                 | Offline, focus timer, export, second account                 |

## 14. Status (2026-12-27)

Built: everything in P0 and P1 except offline *sync* verification — quick
capture, inbox, Today with timeline, plan day, upcoming, areas/projects,
recurring tasks, subtasks, Jira link, routines, habits, day review, focus
timer, drag to reorder, in-app reminders, export, PWA shell.

Supabase sync and sign-in are live. Push reminders to a closed app were set up
and seen arriving on the owner's iPhone on 2026-12-29. See docs/SETUP.md.

Not started: P2.

## 15. Requested next (logged 2026-12-28)

1. _Built 2026-12-28._ **Week view.** Switch from the single day to seeing the
   whole week. Rebuilt the same day as a week calendar: seven days on one hour
   grid, blocks dragged across days and times, untimed tasks above each day.
2. _Built 2026-12-28._ **Notes section.** A place to take notes, separate from
   tasks. Needs migration `0003_notes.sql` applied to Supabase.
3. _Built 2026-12-28 (click a title to rename in place; the arrow on the row
   opens the details)._ **Editing task titles and details.** This exists (click a task's title to
   open the editor, where title, notes, dates and the rest can be changed), but
   it was not found in use, so the fix is discoverability: consider editing the
   title in place in the list, and a visible edit affordance on the row.

4. _Built 2026-12-28._ **Choose the time when blocking a task.** "Set time" in Plan day, the clock
   button on a task row and the "+" chips on the phone's timeline tab all drop
   the task into the next free slot (in practice, right now) without asking.
   They should open a small picker for start time and length first, as Google
   Calendar does, with the next free slot only as the suggested default.
   Auto-block keeps placing without asking.

5. _Partly built 2026-12-28._ **Easier ways to give things a time.** Built:
   dragging across the timeline with a mouse draws a block, and the dialog that
   follows can give it to one of the day's tasks. Still open: dragging a task
   onto the timeline by touch, and drawing a block by touch (on a phone a drag
   on empty space scrolls the day).

6. _Built 2026-12-28._ **See the backlog easily.** A Backlog section on the day
   (first four, "Show all"), each with a one-click "→ Today", and a Backlog
   scope in search that lists them all.
7. _Built 2026-12-28._ **Search.** One search (header button, Ctrl/⌘ K) over
   tasks, calendar blocks and notes, with scopes.
8. _Built 2026-12-28._ **One clean way to add a task with everything.** The
   pencil in the capture box (or Shift+Enter) opens the full form, pre-filled
   from what was typed; time and length are part of the form, for new and
   existing tasks.

9. _Built 2026-12-28, not yet tried on a real phone._ **Dragging by touch.**
   Press and hold a task, then drag: reorder the list, drop onto the timeline,
   move between days in the week. Press and hold empty timeline to draw a block.

### Requested 2026-12-30

- Self-service sign-up: anyone can make their own account from the sign-in
  screen, with no step for the owner. Built 2026-12-30: email and password,
  no confirmation email, plus a "Forgot password?" link. Needs two switches in
  Supabase (docs/SETUP.md, step 1.3).

- Built 2026-12-30, from the owner's feedback: nicer empty states (shared
  `Empty` component); a wider capture parser (time ranges, bare times, month
  dates, `by`, `next friday`, `in 20 minutes`, spoken lengths, `!!`, `every
  monday`, quotes); Upcoming rebuilt (overdue, day load, blocks and exams,
  add to a day, later weeks, undated); the timer dial turns in single minutes.

### Stretch goals (owner's call, 2026-12-28)

Each needs something outside the code:

- ~~Push reminders to a closed app~~: done 2026-12-29 (docs/SETUP.md step 4).
- Calendar overlay (Google/iCloud): needs a Google Cloud OAuth client.
- Jira ticket sync: needs a Jira API token, used server-side.
- Mac menu-bar shell: needs the Rust/Tauri toolchain.

### Ideas offered, none chosen yet (2026-12-28)

Planning: workload check with working hours; auto-rollover of unfinished tasks;
day templates; estimate vs actual. Doing: Now mode; swipe actions on the phone;
snooze; subtask progress on the row. Review: weekly review; daily journal line.
Notes: links to tasks and projects, turn a line into a task; checklists and
pinning. Capture: paste a list; add from an iOS Shortcut. Safety: trash with
restore; import from Reminders or Todoist; shortcut cheat sheet; accent colour.

### Built 2026-12-29

Planned list grouped by time slot; habits with a length and a time slot on the
timeline; habits with a daily number; swipe actions on the phone; workload
check with a day-length setting; weekly review (including study time by topic);
recently deleted with restore.

### Study mode for a medical student (built 2026-12-28)

Second user is in medical school. Taken from the planner of the owner's
MedCompass project, which is shelved, so nothing links to it. Everything is
behind **Settings → Study mode**, off by default; turning it off hides it and
deletes nothing.

Built:

- Exams with a countdown on Today.
- Study plan from an exam: topics with weight and confidence plus study hours
  per weekday produce study tasks up to the exam date; can be re-planned.
- Spaced review: finishing a study session offers reviews 1, 3, 7 and 14 days on.
- Learning log: the day review asks what was worth remembering and saves it,
  under the date, to a note titled "Learning log".

Stretch goal (owner's call, 2026-12-28): placements, meaning a rotation with
dates and a weekly shift pattern shown on the timeline, study plans that skip
shift days, one-off shifts, and a sign-off checklist with counts.

Not built, still open:

- Built 2026-12-29, for everyone rather than behind study mode: habits with a
  daily number (question-bank questions, Anki cards), and habits with a length
  that can be given a time slot on a day.
- Built 2026-12-29, for everyone: a timer that stands on its own (no task
  needed), set on a dial, with pause, extra time, breaks and rounds. It rings
  until answered while Tempo is open, and sends a push when it is closed.
- Built 2026-12-29: a running timer shows as a block on the calendar and
  follows the timer (more time, stopping early, pauses; a pause over 10 minutes
  splits it). Setting to turn it off.
- Built 2027-01-01: the timer keeps the last three lengths of your own as
  quick buttons; stopping early on a planned block offers to trim it; the
  weekly review adds study time up per exam, with a bar for each.
- Task templates (e.g. lecture: watch, notes, cards) and rotation timetables.
- A generic link on a task (a lecture, a question bank).

## 16. Decisions

- Name: Tempo.
- Study features are opt-in per device (Study mode) and additive: new tables only (2026-12-28).
- Time-blocking is in the MVP.
- Tasks carry an optional Jira link; API sync is later.
- No shared lists between accounts.
- PWA only; no paid Apple Developer account, no native iOS shell.
