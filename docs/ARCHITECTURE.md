# Architecture

## Overview

```
 React views/components
        │  read with hooks        │  write with actions
        ▼                         ▼
   Zustand store (src/lib/store.ts) ── saved to localStorage ("tempo:v1")
        │  dirty queue                      ▲
        ▼                                   │ merge (last write wins)
   sync.ts ── push (upsert) ──► Supabase Postgres ── realtime ──► sync.ts
            ◄── pull (by synced_at) ──
```

The app is **offline-first**. The store in the browser is the source the UI
reads; Supabase is a replica that other devices sync through. Everything works
with no network and no account.

## Data model

All synced tables share: `id` (uuid made on the client), `user_id`,
`updated_at` (client clock), `synced_at` (server clock), `deleted`.

| Table      | Holds                                                                    |
| ---------- | ------------------------------------------------------------------------ |
| `areas`    | Top-level buckets (Work, Personal), with a colour                         |
| `projects` | Optional grouping inside an area                                         |
| `tasks`    | Title, notes, area, project, `parent_id` (subtask), `done`, `scheduled_date` (day to do it), `due_date`, priority 0–3, `estimate_min`, `spent_min`, Jira key/url, `recurrence`, `sort` |
| `blocks`   | A time block: `date`, `start_min`, `duration_min`, and either `task_id` or a free-form `label` |
| `routines` | A named daily checklist                                                   |
| `habits`   | Something ticked per day. `routine_id` set = a step of that routine; null = a standalone habit with `target_per_week` |
| `checks`   | One habit ticked on one date. Unticking soft-deletes it                   |
| `notes`    | Free text in `body`; the first line is shown as the title                 |

`push_subscriptions` (one row per device that wants push) is not part of the
sync engine; `push.ts` upserts it directly.

There are no foreign keys between synced tables, on purpose: rows can arrive in
any order and deletes are soft. The client hides orphans (for example a block
whose task is gone).

Definitions used across the UI:

- **Inbox** = open tasks with no area.
- **Backlog** = open tasks with no scheduled date and no due date.
- **Planned for a day** = scheduled that day, or due that day with no scheduled
  date. **Overdue** (shown on today only) = scheduled or due before today.
  See `partitionDay` in `src/lib/day.ts`.

## Store (`src/lib/store.ts`)

One Zustand store holds `data` (a record per table, keyed by id), `dirty`
(`"table:id"` keys not yet pushed), `cursors` (per-table pull position),
`owner` (user id the cache belongs to), `settings` (per device) and sync status.
It is written to `localStorage` 200 ms after any change and on `pagehide`.

`put(table, row)` is the only primitive write: it stamps `updated_at`, stores
the row and marks it dirty. `patch` and `remove` build on it. Everything else
(`addTask`, `toggleTask`, `blockTask`, `capture`, `toggleCheck`, `reorderTask`,
`logFocus`, `deleteTask`…) is a plain exported function in the same file, so it
can be unit-tested without React.

UI state that should not persist (current view, open dialogs, viewed date)
lives in a second store in `src/lib/ui.ts`, with the shared hooks `useTasks`,
`useAreas`, `useToday`, `useNowMinutes`.

## Sync (`src/lib/sync.ts`, `merge.ts`)

`startSync(userId)` runs on sign-in. `syncNow()` does **pull then push**:

- **Pull:** per table, select rows with `synced_at` greater than the stored
  cursor, 1000 at a time, and merge them. The cursor is the largest `synced_at`
  seen. `synced_at` is set by a database trigger, so a device with a wrong
  clock cannot hide its rows from others.
- **Push:** upsert every dirty row (500 per request, parents first). A row
  edited again mid-request stays dirty.
- **Realtime:** a Supabase channel delivers other devices' changes as they
  happen. These merge but do **not** move the cursor, so rows written while
  this device was offline are still fetched by the next pull.
- **Triggers:** a push runs 400 ms after a local change; a full sync runs on
  window focus, on coming back online, and when the tab becomes visible.

**Conflicts** are resolved per row by latest `updated_at`, in two places: the
client (`pickNewer`) and the `tempo_touch` database trigger, which ignores an
update older than the stored row.

**Accounts:** every row is limited to its owner by Row Level Security. If the
signed-in user differs from the cache's `owner`, the cache is cleared before
anything is pushed. Data captured in local-only mode has no owner and is
uploaded on first sign-in.

### Adding a table

1. Add the interface, the `Tables` entry and the name in `TABLES` (`types.ts`).
   Add it to `emptyData()`.
2. Write `supabase/migrations/000N_….sql`: same shared columns, the
   `tempo_touch` trigger, the `(user_id, synced_at)` index, RLS "owner only",
   and `alter publication supabase_realtime add table`.
3. Add actions in `store.ts` and tests in `src/lib/__tests__/store.test.ts`.

For a new **column**: add it to the type and a migration, give it a default in
the `add…` action, and backfill old cached rows in `load()` (see `spent_min`).

## Features

### Habits on the timeline, and habits with a number

- A habit has an optional `duration_min`. A block with `habit_id` set is that
  habit given a time on one day (`blockHabit`, `scheduleHabit`): from the clock
  on its row, or by dragging the row onto the timeline. It is per day, not a
  repeating slot. Ticking the block ticks the habit for the block's date.
- A habit with `target_count` is done on a day only when that day's check has
  `count` at or above it (`setCount`, `checkedDates`, `doneOn`). Ticking it
  logs the whole number; a plain habit has `count` null.
- A push that fails because a column does not exist yet (PGRST204) is treated
  like a missing table: the rows stay queued until the migration is applied.

### Smaller features added 2026-12-29

- **Planned list** (`splitByTime`): tasks with a block come first in time order
  with their slot; the rest sit under "No time yet" in manual order.
- **Workload check** (`dayLoad`, `settings.capacityMin`): a day's open tasks
  (block length, else estimate) plus non-task blocks; over the day length shows
  an amber chip. 0 turns it off.
- **Swipe** (`swipe.ts`, `TaskRow`): touch only. Right completes, left moves to
  tomorrow, both with Undo. A press-and-hold drag takes priority.
- **Weekly review** (`week.ts`, `WeekReview.tsx`): opened from the week view.
  Tasks finished in the week by area with focus time, habits against their
  weekly target, study time per exam and by topic (study mode), and leftovers that can
  be moved to next Monday.
- **Recently deleted** (`trash.ts`, Settings): soft-deleted tasks and notes
  from the last 30 days, with Restore (`restoreTask` also restores subtasks and
  blocks). Study sessions removed by re-planning are not listed.

### Study mode (`study.ts`, `ExamsView.tsx`)

Off by default; `settings.studyMode` (per device) turns it on. Built for a
medical student, taken from the planner of the owner's shelved MedCompass
project. Turning it off hides the Exams screen, the countdown on Today and the
review offer. Nothing is deleted, and study sessions stay as ordinary tasks.

- **`exams`**: name, date, area, `topics` (JSON: name, weight 1 to 3,
  confidence 1 to 5), `availability` (study minutes per weekday, Monday first)
  and `session_min`.
- **`studies`**: links a task to an exam and topic. `step` is 0 for a planned
  session and 1 and up for its reviews. Tasks have no study columns, so the
  feature adds nothing to existing tables.
- **Plan** (`planSessions`, `generatePlan`): from today to the day before the
  exam, each day is filled to its study time with sessions. Topics share them in
  proportion to `weight + (5 − confidence)`, interleaved. Each session is a task
  (`Study: <topic>`) with a day and an estimate. Planning again keeps finished
  sessions, subtracts their time from that day, and replaces open ones from today.
- **Spaced reviews** (`addReviews`, `completeTask`): completing a session shows
  "Add reviews" on the toast, which creates `Review: <topic>` tasks 1, 3, 7 and
  14 days on, stopping before the exam.
- **Learning log** (`appendLog`, `logLearning`): the day review has a line for
  something learned. It is added under a heading for the date in the note whose
  first line is "Learning log" (created the first time), newest day first. It
  is a normal note, so there is no new table.
- A new exam takes the area and hours of the last one; the first uses (or
  creates) an area named Study so sessions do not land in the Inbox.

### Quick capture (`parse.ts`)

A rule-based parser, not AI. It splits the line into words and, left to right,
removes tokens it recognises; what is left is the title.

| Token | Sets |
| --- | --- |
| `#work` | Area (prefix of an area name) |
| `today`, `tonight`, `tomorrow`/`tmr`, `day after tomorrow`, `mon`…`sunday`, `this fri`, `next fri` (the Friday of next week), `this/next weekend`, `next week`, `next month`, `in 3 days`, `in a month`, `end of week`/`eow`, `end of month`/`eom`, `5 jan`, `jan 5th`, `5th of january 2027`, `2027-01-04`, `05/01/2027` (day first); an `on` in front is dropped | `scheduled_date` |
| `due <date>`, `by <date>`; here `the 5th` and `5/1` also count as dates | `due_date` |
| `at 14:30`, `at 3` (1 to 7 with no am/pm means the afternoon), `3pm`, `3.30pm`, `14:30`, `noon`, `at midnight` | `start_min` → also creates a time block |
| `2-3pm`, `11-1pm`, `9:30-11`, `from 2 to 3pm`, `10am until 1` | `start_min` and, unless a length is given, `estimate_min` |
| `in 20 minutes`, `in an hour` (needs `nowMin`) | `start_min` counted from now |
| `30m`, `90min`, `1h`, `1.5h`, `1h30m`, `1h 30m`, `30 minutes`, `two hours`, `an hour and a half`, `half an hour` | `estimate_min` (and the block length); a `for` just before it is dropped |
| `p1`…`p3`, `!`…`!!!`, `high/medium/low priority` | Priority |
| `daily`, `weekly`, `monthly`, `weekdays`, `every day/weekday/week/month`, `every monday` (weekly from that day) | `recurrence` |
| `POD-123` | `jira_key` (kept in the title) |
| `https://…/browse/POD-123` | `jira_key` + `jira_url` (removed from title) |
| `"quoted words"` | Always title, whatever they say |

Guards against reading too much: a bare number is never a time (`Buy 12
eggs`), a bare `5th` or `24/7` is never a date outside `on`/`by`/`due`, and
`midnight` needs its `at`. A trailing comma or full stop on a word is ignored.

`capture()` in `store.ts` turns the result into a task. Captured on the Today
view, an undated task is scheduled for the day being viewed; the active area
filter becomes its area. `QuickCapture.tsx` shows the parse live as chips.

**Voice** (`speech.ts`): the mic button uses the browser's speech recognition
(`SpeechRecognition` / `webkitSpeechRecognition`) and is hidden where that does
not exist. The transcript goes through `normalizeSpeech` (drops the trailing
full stop, `3 PM` → `3pm`, `hashtag work` → `#work`, `priority one` → `p1`) and
is placed in the capture box to check; nothing is saved until Enter. Audio is
handled by the browser's own speech service, not by Tempo.

**Upcoming** (`upcoming.ts`, `UpcomingView.tsx`): `lookAhead` sorts open tasks
into overdue, the next seven days (each with its tasks in time order, blocks
that are not tasks, exams and `dayLoad`), later weeks and undated. Each day has
an inline add that goes through the same parser.

**Empty lists** use `components/Empty.tsx` (icon, title, a sentence on what
goes here, optional action).

To add a token: extend `parseCapture`, add a row to the `it.each` tables in
`parse.test.ts`, and update the table in the README.

### Timeline (`Timeline.tsx`, `layout.ts`)

A 24-hour column, 52 px per hour. Blocks are absolutely positioned from
`start_min` and `duration_min`. Dragging uses pointer events with pointer
capture: the body moves, the bottom 8 px resizes, both snap to 15 minutes and
are written once on release. A press without movement opens the block editor.
Overlapping blocks are placed side by side by `assignColumns`.

Ways a block is made:

- **Asking first** (`scheduleTask` in `ui.ts`): a task row's clock button, "Set
  time" in Plan day, "Block time" in the task editor and the phone's "No time
  yet" chips open `BlockEditor` with the next free slot as a suggestion.
  Nothing is placed until Save. A task with no estimate takes the block's length.
- **Drawing:** dragging across empty timeline with a mouse draws a block, then
  opens the same dialog, where it can be a label or one of the day's untimed
  tasks. A plain click makes a 30-minute block at that time.
- **Without asking** (`blockTask` in `store.ts`): dropping a task row on the
  timeline, and **Auto-block** in Plan day, which fills free slots.

`nextFreeSlot` starts from now on today and 09:00 on other days.

### Week view (`WeekView.tsx`)

The Today screen has a Day/Week switch (`mode` in the UI store); on a phone it
is a third tab beside List and Timeline. The week is the same `Timeline`
component given seven dates instead of one: one hour grid, a column per day,
and above each day its tasks that have no time yet. All blocks sit in a single
layer positioned by day and time, so dragging one to another day never
re-creates its element (which would drop the pointer). Moving a block to
another day moves its task's day too; dropping an untimed task on the grid
gives it that day and time; dropping it on a day's header only changes the day.
Below a minimum column width the days scroll sideways. The arrows and ← → move
a week at a time.

### Drag and drop by touch (`touchDrag.ts`)

Drop targets are written once, for the browser's drag-and-drop events. Those
only run reliably for a mouse, so `installTouchDrag` (called once in
`main.tsx`) turns a press-and-hold on any `draggable` element into the same
`dragstart`, `dragover` and `drop` events, built with a real `DataTransfer`,
while a clone of the element follows the finger. Moving before the hold
completes is treated as a scroll. So anything made `draggable` with an
`onDragStart` works by touch with no extra code.

Drawing a block is separate, in `Timeline`: a press-and-hold on empty space
starts the draw, and from then on the grid cancels `touchmove` so the day does
not scroll under it.

### Task form (`TaskEditor.tsx`)

One form for every field, including the time and length the task is blocked
for. With an `id` it edits that task and saves as you go; the time fields read
and write the task's block on its planned day. With `initial` it holds a draft
in local state and creates the task (and block) only on "Add task". The capture
box opens it pre-filled from the parsed text (pencil button or Shift+Enter).

### Search and backlog (`search.ts`, `Search.tsx`)

`search(data, query, scope)` is a pure function over the store: every word must
appear, in the task's title, notes or Jira key, a block's label, or a note.
Open tasks rank above done ones and title matches above matches in notes. The
Backlog and Done scopes list their contents with no query. Backlog means open,
top-level, with no planned day and no due date (`isBacklog`); the same test
feeds the Backlog section on the day.

### Week view, superseded note

The first week view was a board of seven task lists with no hour grid; it was
replaced the same day and no longer exists.

### Notes (`notes.ts`, `NotesView.tsx`)

A note is one text field. `noteTitle` takes its first non-empty line as the
title and `notePreview` the rest; the list is ordered by last edit and filtered
by a plain text search. Edits save as you type, through the store like
everything else.

### Renaming in place (`TaskRow.tsx`)

Clicking a task's title turns it into a text field (Enter or clicking away
saves, Escape cancels, an empty title is ignored). The arrow at the end of the
row, or the chips under the title, opens the full editor.

### Recurring tasks (`recurrence.ts`)

Completing a repeating task creates a copy dated at the next occurrence after
today, then clears `recurrence` on the completed one so reopening it cannot
create duplicates.

### Routines and habits (`habits.ts`, `DayHabits.tsx`, `HabitsView.tsx`)

Both are `habits` rows; a routine step just has a `routine_id`. Ticking writes
a `checks` row for that habit and date. Streaks count days for an every-day
habit and weeks for an "N× a week" habit; the current day or week never breaks
a streak until it is over.

### Timer (`focus.ts`, `dial.ts`, `alarm.ts`, `useTimer.ts`, `Timer*.tsx`, `FocusBar.tsx`)

One timer at a time, stored in `localStorage` (`tempo:focus`) so it survives a
reload. It can be for a task (the whole minutes worked are added to the task's
`spent_min` when it stops or reaches zero) or stand alone with a label. It can
be paused (`startedAt` moves forward on resume, so paused time never counts),
extended, followed by a break, and run in rounds that start by themselves.

- **Setting it** (`TimerSheet`, `TimerDial`): a dial where one turn is an hour.
  The ring follows the pointer exactly while the value snaps to whole minutes when turned and to the nearest five on a single press (`dial.ts`); the
  number in the middle can be typed. The quick-length buttons are the fixed
  `PRESETS` plus the last three lengths of the user's own (`remember`,
  `quickLengths`; setting `recentTimers`, this device only). The "what for"
  field suggests the last five names used (`rememberLabel`, setting
  `recentLabels`, a `datalist`). Starting turns the same sheet into the
  countdown. The timer button in the header opens it; a task's Focus button
  opens it for that task. A planned study session (study mode) starts at its
  own length.
- **Running it** (`useTimer`, mounted once by `TimerHost`): ends it with one
  long timeout rather than a ticking interval, because browsers slow repeating
  timers in background tabs; shows the countdown in the tab title.
- **Ringing** (`alarm.ts`): Web Audio, no sound file, scheduled on the audio
  clock so it keeps time in a background tab. A timer that waits for an answer
  rings until answered (`TimerHost` shows the card); one that carried on by
  itself chimes once. A timer that ran out more than 90 seconds ago, with the
  app closed, is reported without ringing.
- **On the calendar** (`timerBlock.ts`, setting `timerBlocks`, on by default):
  a focus timer is an ordinary block from when it started to when it will end,
  in clock time. The session holds `blockId`, `blockFrom` and `blockOwn`. More
  time moves the end; a pause of up to 10 minutes stretches it; a longer pause
  ends the block where the pause began and resuming starts a new one. Stopping
  ends it there, and a block of the timer's own under 2 minutes is removed. A
  timer for a task whose block covers now uses that block and only ever
  lengthens it. Stopping such a timer from a button (`stopTimer` in
  `focus.ts`) with 5 minutes or more of the block unused shows a message
  offering "Trim block" (`trimTo`), which can be undone. Rounds get a block each; breaks are gaps. "+5 min" on a
  finished timer lengthens the same block. Blocks stop at midnight. The
  timeline marks the live block (`data-live`).
- **With the page closed** (`timerPush.ts`, migration 0007, `send-reminders`):
  the app writes the end time to the `timers` table. Each minute the sender
  takes the timers ending before its next run and, in a background task, waits
  until 4 seconds after each ends, deletes the row and, only if the row was
  still there, pushes "time's up" to the user's devices. A page that rings
  deletes its row first, so its owner is not notified twice. `timers` is not
  part of the sync engine.

### Reminders (`reminders.ts`, `useReminders.ts`, `push.ts`, `sw.js`)

`dueReminders` is a pure function: given blocks, the time and what has already
fired today, it returns what to show. Two delivery paths use the same rules:

- **App open:** `useReminders` checks every 20 s and calls `notify()`.
- **App closed:** the device stores a push subscription with its time zone and
  reminder times; the `send-reminders` Edge Function, run every minute by
  `pg_cron`, sends Web Push; `sw.js` shows it. A device with an active push
  subscription skips the in-app path so nothing is shown twice.

### PWA (`public/sw.js`, `manifest.webmanifest`)

The service worker is registered only in production builds. Pages are fetched
network-first with a cached fallback; hashed assets are cache-first. Data is
never cached by the service worker.

## Testing

- **Unit (Vitest):** everything in `src/lib`. The store runs under Node with
  no `localStorage`; it falls back to in-memory state. Reset between tests with
  `useStore.getState().reset(null)`.
- **Browser (Playwright):** `e2e/*.spec.ts`, against a dev server on port 5199
  in local-only mode, so no backend is needed. `mobile.spec.ts` runs at phone
  size. Use `page.clock` to control time (focus timer, reminders, "now" line).
  Wait for the debounced save before `page.reload()` (see `today.spec.ts`).
- Sync has unit tests for merging only. There is no automated test against
  Supabase yet.
