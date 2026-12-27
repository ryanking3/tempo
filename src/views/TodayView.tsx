import { useEffect, useMemo, useState } from 'react'
import { DayHabits } from '../components/DayHabits'
import { Icon } from '../components/Icon'
import { Timeline } from '../components/Timeline'
import { TaskRow } from '../components/TaskRow'
import { addDays, formatDay, formatDuration, formatShortDate } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { blockTask, live, reorderTask, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { useNowMinutes, useTasks, useToday, useUi } from '../lib/ui'

/** Example lines that teach the capture syntax; tapping one fills the capture box. */
const EXAMPLES = ['Call dentist tomorrow at 3pm 30m', 'Gym at 18:00 1h #personal', 'Pay rent due fri p1']

export function TodayView() {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const setDate = useUi((s) => s.setDate)
  const setPlanning = useUi((s) => s.setPlanning)
  const setReviewing = useUi((s) => s.setReviewing)
  const setDraft = useUi((s) => s.setDraft)
  const tasks = useTasks()
  const blocks = useStore((s) => s.data.blocks)
  const patch = useStore((s) => s.patch)
  const now = useNowMinutes()
  // From late afternoon the day is for closing out, so Review takes the emphasis.
  const evening = date === today && now >= 16 * 60
  const [pane, setPane] = useState<'list' | 'timeline'>('list')
  const [isDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)

  const { planned, overdue, done } = useMemo(() => {
    const day = partitionDay(tasks, date, today)
    // The day's list is in manual order; drag a row to move it.
    return { ...day, planned: [...day.planned].sort((a, b) => a.sort - b.sort) }
  }, [tasks, date, today])
  /** Task id → start of its block on this day. */
  const blockStart = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of live(blocks)) if (b.date === date && b.task_id) map.set(b.task_id, b.start_min)
    return map
  }, [blocks, date])

  const unblocked = planned.filter((t) => !blockStart.has(t.id))
  const plannedMin = planned.reduce((sum, t) => sum + (t.estimate_min ?? 0), 0)
  const total = planned.length + done.length
  const go = (d: string) => setDate(d === today ? null : d)
  const empty = total === 0 && overdue.length === 0

  // ← and → move between days, T returns to today (when not typing or in a dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return
      if (e.key === 'ArrowLeft') setDate(addDays(date, -1) === today ? null : addDays(date, -1))
      else if (e.key === 'ArrowRight') setDate(addDays(date, 1) === today ? null : addDays(date, 1))
      else if (e.key === 't') setDate(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [date, today, setDate])

  const blockAction = (t: Task) =>
    blockStart.has(t.id) ? undefined : (
      <button
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800"
        onClick={() => blockTask(t.id, date)}
        aria-label="Block"
        title="Add to the timeline"
      >
        <Icon name="clock" />
      </button>
    )

  const tryExample = (text: string) => {
    setDraft(text)
    document.querySelector<HTMLInputElement>('[aria-label="Quick capture"]')?.focus()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* One row on a wide window; on a phone the day and view switch sit above the summary and actions. */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
        <div className="flex items-center gap-1">
          <button className="btn btn-ghost h-9 w-9 px-0" onClick={() => go(addDays(date, -1))} aria-label="Previous day">
            <Icon name="chevron-left" />
          </button>
          <div className="min-w-0 px-1">
            <h1 className="truncate text-xl leading-tight font-semibold">{formatDay(date, today)}</h1>
            <div className="truncate text-xs text-zinc-500">{formatShortDate(date)}</div>
          </div>
          <button className="btn btn-ghost h-9 w-9 px-0" onClick={() => go(addDays(date, 1))} aria-label="Next day">
            <Icon name="chevron-right" />
          </button>
          {date !== today && (
            <button className="btn ml-1 px-2 py-1 text-xs" onClick={() => setDate(null)}>
              Today
            </button>
          )}
          <span className="flex-1" />
          <div className="flex rounded-lg bg-zinc-200/70 p-0.5 md:hidden dark:bg-zinc-800" role="tablist">
            {(['list', 'timeline'] as const).map((p) => (
              <button
                key={p}
                role="tab"
                aria-selected={pane === p}
                className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                  pane === p ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-zinc-500'
                }`}
                onClick={() => setPane(p)}
              >
                <Icon name={p === 'list' ? 'list' : 'clock'} size={14} />
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              className="hidden h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-zinc-200 sm:block dark:bg-zinc-800"
              role="progressbar"
              aria-label="Tasks done"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done.length}
            >
              <div
                className="h-full rounded-full bg-indigo-500 transition-[width] duration-300"
                style={{ width: total ? `${(done.length / total) * 100}%` : 0 }}
              />
            </div>
            <div className="truncate text-xs text-zinc-500" data-testid="day-summary">
              {total ? `${done.length} of ${total} done` : 'Nothing planned yet'}
              {plannedMin > 0 && ` · ${formatDuration(plannedMin)} left`}
            </div>
          </div>
          <button
            className={`btn px-2.5 ${evening ? 'btn-primary' : ''}`}
            onClick={() => setReviewing(true)}
            aria-label="Review"
            title="Review the day"
          >
            <Icon name="moon" size={15} />
            {/* On a phone the label goes to whichever of the two is the main action. */}
            <span className={evening ? '' : 'hidden sm:inline'}>Review</span>
          </button>
          <button
            className={`btn px-2.5 ${evening ? '' : 'btn-primary'}`}
            onClick={() => setPlanning(true)}
            aria-label="Plan day"
            title="Plan the day"
          >
            <Icon name="sun" size={15} />
            <span className={evening ? 'hidden sm:inline' : ''}>Plan day</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 gap-4 md:grid-cols-2">
        <div className={`min-h-0 min-w-0 overflow-y-auto ${pane === 'list' ? '' : 'hidden md:block'}`}>
          {overdue.length > 0 && (
            <>
              <div className="section-title !mt-0 text-red-600 dark:text-red-400">
                Overdue · {overdue.length}
                <button
                  className="btn ml-auto px-2 py-0.5 text-xs normal-case"
                  onClick={() => overdue.forEach((t) => patch('tasks', t.id, { scheduled_date: date }))}
                >
                  Move all to today
                </button>
              </div>
              <div className="card">
                {overdue.map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    actions={
                      <button
                        className="btn px-2 py-1 text-xs"
                        onClick={() => patch('tasks', t.id, { scheduled_date: date })}
                      >
                        → Today
                      </button>
                    }
                  />
                ))}
              </div>
            </>
          )}

          <div className={`section-title ${overdue.length ? '' : '!mt-0'}`}>Planned · {planned.length}</div>
          {planned.length ? (
            <div className="card">
              {planned.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  hideDate={date}
                  startMin={blockStart.get(t.id)}
                  actions={blockAction(t)}
                  onReorder={(id, after) => reorderTask(id, t.id, after, planned)}
                />
              ))}
            </div>
          ) : empty ? (
            <div className="card px-4 py-6 text-sm" data-testid="empty-day">
              <p className="font-medium">A clear day.</p>
              <p className="mt-1 text-zinc-500">
                Type a task in the box above, or pull in older ones with <b>Plan day</b>. Dates, times and lengths are
                understood as you type. Try one:
              </p>
              <div className="mt-3 flex flex-col items-start gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex} className="chip cursor-pointer px-2 py-1 hover:bg-zinc-200 dark:hover:bg-zinc-700" onClick={() => tryExample(ex)}>
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="card px-4 py-6 text-center text-sm text-zinc-500">
              {done.length ? 'Everything planned is done.' : 'Nothing planned. Add a task above or use Plan day.'}
            </div>
          )}

          <div className="mt-5">
            <DayHabits date={date} />
          </div>

          {done.length > 0 && (
            <>
              <div className="section-title !mt-0">Done · {done.length}</div>
              <div className="card">
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} hideDate={date} startMin={blockStart.get(t.id)} />
                ))}
              </div>
            </>
          )}
        </div>

        <div className={`flex min-h-0 min-w-0 flex-col ${pane === 'timeline' ? '' : 'hidden md:flex'}`}>
          {/* On a phone the list is on another tab, so tasks without a time are offered here. */}
          {unblocked.length > 0 && (
            <div className="mb-2 flex items-center gap-1.5 overflow-x-auto md:hidden" aria-label="Not on the timeline">
              <span className="shrink-0 text-xs text-zinc-400">No time yet</span>
              {unblocked.map((t) => (
                <button
                  key={t.id}
                  className="chip shrink-0 cursor-pointer border border-dashed border-zinc-300 bg-transparent py-1 dark:border-zinc-700 dark:bg-transparent"
                  onClick={() => blockTask(t.id, date)}
                  title="Add to the timeline"
                >
                  <Icon name="plus" size={12} />
                  {t.title}
                </button>
              ))}
            </div>
          )}
          <div className="section-title !mt-0 hidden md:flex">Schedule</div>
          <div className="min-h-0 flex-1">
            <Timeline date={date} active={pane === 'timeline' || isDesktop} />
          </div>
        </div>
      </div>
    </div>
  )
}
