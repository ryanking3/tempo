# Design

What the interface is trying to do, where the ideas come from, and how to check
a change. Read this before changing layout or interaction.

## The daily loop

Tempo exists for one loop, and every screen is judged by how well it serves it:

1. **Capture** the moment something comes up, without deciding anything.
2. **Plan** the day: pick what matters and give it a time.
3. **Do**: see what is now and next, tick things off.
4. **Review**: close the day, move what is left.

## Principles

| Principle | What it means here |
| --- | --- |
| Content before chrome | On a phone the first task is visible without scrolling. Controls stay compact; routines and habits sit below the tasks. |
| Capture is always one step away | The capture box is on every screen; `n` or `/` focuses it; voice where the browser supports it. |
| Recognition over recall | The capture syntax is never something to memorise: the first-run card offers examples, hints appear while typing, and chips show what was understood before saving. |
| Show the state of the day | Progress bar and "3 of 7 done · 2h left"; the time a task is blocked for shows on its row; a "now" line and shaded past on the timeline. |
| Undo instead of "are you sure?" | Completing, deleting and bulk moves happen at once and offer Undo in a toast. Confirm dialogs are kept only where history is destroyed (deleting a habit or an area). |
| Time-aware emphasis | Before 16:00 "Plan day" is the primary button; after it, "Review". |
| One primary action per view | A single filled button; the rest are outline or icon buttons. |
| Touch targets of 40px or more | Checkboxes and icon buttons pad out to that even when the glyph is small. |
| Nothing moves under the pointer | Showing or hiding helpers must not shift the page (see CLAUDE.md). |
| Works without a pointer | Every control has an accessible name and a visible focus ring; ← → change day, `t` returns to today, Esc closes dialogs. |
| Calm by default | Neutral surfaces; colour is reserved for areas, the accent and warnings. Honours reduced-motion and dark mode. |

These follow the usual foundations: Nielsen's heuristics (visibility of system
status, user control and freedom, error prevention, recognition rather than
recall), Fitts's law (large, close targets for frequent actions), Hick's law
(few choices at each step), progressive disclosure (detail lives in the editor,
not the row) and Gestalt grouping (cards and section labels).

## What other apps get right

Drawn from general knowledge of these products, not a fresh review of them.

| App | Idea taken |
| --- | --- |
| Things | Today as the home screen; quiet typography; "When" as quick choices (Today, Tomorrow, Someday). |
| Todoist | Natural-language capture with the parse shown as you type; undo toast after completing. |
| Sunsama | Planning and shutdown as deliberate daily rituals; estimates added up for the day. |
| Structured | The day as a visual timeline; unscheduled tasks kept beside it, one tap to place. |
| TickTick | Tasks, habits and a focus timer in one place. |
| Akiflow / Motion | Time-blocking tasks straight onto the day; auto-placing into free slots. |

Not taken, on purpose: gamified points, AI auto-scheduling that moves things
without being asked, and nested project hierarchies.

## Checking a change

Use the app the way a person would, on both sizes, with realistic data:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite --port 5197 --strictPort --bypass-lock
```

That is a local-only copy: no account, nothing synced, data discarded with the
browser profile. Drive it with a headless Playwright browser at 1280×800 and at
an iPhone size, screenshot each screen, and look at the result. For each screen
ask: is the next action obvious, is anything cut off or overflowing, does it
read in dark mode, can it be done by keyboard, and did anything jump?

Behaviour worth keeping is pinned by tests in `e2e/` (undo, hints, phone
overflow, each screen opening at its top).

## Known gaps

- Reordering and dragging a task onto the timeline need a mouse; on a phone the
  clock button and the "No time yet" strip do the same job.
- Touch-dragging blocks is unconfirmed on a real iPhone (the voice button works).
- The planned list is in manual order, not time order, once tasks have times.
- No workload warning when more is planned than the day can hold.
- No onboarding beyond the first-run card.
