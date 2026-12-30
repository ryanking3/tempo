import { useEffect, useMemo, useState } from 'react'
import { DayHabits } from '../components/DayHabits'
import { ExamCountdown } from '../components/ExamCountdown'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { Timeline } from '../components/Timeline'
import { TASK_DRAG_TYPE, TaskRow } from '../components/TaskRow'
import { addDays, formatDay, formatDuration, formatShortDate, formatWeek, weekStart } from '../lib/dates'
import { dayLoad, partitionDay, splitByTime, type Slot } from '../lib/day'
import { isBacklog } from '../lib/search'
import { live, reorderTask, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { WeekView } from './WeekView'
import { scheduleTask, useNowMinutes, useTasks, useToday, useUi } from '../lib/ui'

/** Example lines that teach the capture syntax; tapping one fills the capture box. */
const EXAMPLES = ['Call dentist tomorrow at 3pm 30m', 'Gym at 18:00 1h #personal', 'Pay rent due fri p1']

export function TodayView() {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const setDate = useUi((s) => s.setDate)
  const setPlanning = useUi((s) => s.setPlanning)
  const setReviewing = useUi((s) => s.setReviewing)
  const setDraft = useUi((s) => s.setDraft)
  const mode = useUi((s) => s.mode)
  const setMode = useUi((s) => s.setMode)
  const week = mode === 'week'
  /** Days the arrows move by. */
  const step = week ? 7 : 1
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
    const map = new Map<string, Slot>()
    for (const b of live(blocks)) {
      if (b.date === date && b.task_id) map.set(b.task_id, { start: b.start_min, end: b.start_min + b.duration_min })
    }
    return map
  }, [blocks, date])
  /** Tasks on the calendar come first, in time order; the rest keep their manual order. */
  const { timed, untimed } = useMemo(() => splitByTime(planned, blockStart), [planned, blockStart])

  /** Open tasks with no day and no deadline: always in reach while planning. */
  const backlog = useMemo(() => tasks.filter(isBacklog), [tasks])
  const [allBacklog, setAllBacklog] = useState(false)
  const BACKLOG_PREVIEW = 4
  const unblocked = untimed
  const capacity = useStore((s) => s.settings.capacityMin)
  const load = useMemo(() => dayLoad(planned, live(blocks).filter((b) => b.date === date)), [planned, blocks, date])
  const plannedMin = load.minutes
  const over = capacity > 0 ? load.minutes - capacity : 0
  const total = planned.length + done.length
  /** What the summary counts: the day, or the whole week in week view. */
  const shown = useMemo(() => {
    if (!week) return { done: done.length, total }
    let doneCount = 0
    let all = 0
    for (let i = 0; i < 7; i++) {
      const day = partitionDay(tasks, addDays(weekStart(date), i), today)
      doneCount += day.done.length
      all += day.done.length + day.planned.length
    }
    return { done: doneCount, total: all }
  }, [week, done.length, total, tasks, date, today])
  const go = (d: string) => setDate(d === today ? null : d)
  const empty = total === 0 && overdue.length === 0

  // ← and → move between days, T returns to today (when not typing or in a dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return
      if (e.key === 'ArrowLeft') setDate(addDays(date, -step) === today ? null : addDays(date, -step))
      else if (e.key === 'ArrowRight') setDate(addDays(date, step) === today ? null : addDays(date, step))
      else if (e.key === 't') setDate(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [date, today, setDate, step])

  const blockAction = (t: Task) =>
    blockStart.has(t.id) ? undefined : (
      <button
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800"
        onClick={() => scheduleTask(t.id, date)}
        aria-label="Block"
        title="Give it a time"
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
          <button className="btn btn-ghost h-9 w-9 px-0" onClick={() => go(addDays(date, -step))} aria-label={week ? 'Previous week' : 'Previous day'}>
            <Icon name="chevron-left" />
          </button>
          <div className="min-w-0 px-1">
            <h1 className="truncate text-xl leading-tight font-semibold">
              {week ? formatWeek(date, today) : formatDay(date, today)}
            </h1>
            <div className="truncate text-xs text-zinc-500">
              {week
                ? `${formatShortDate(weekStart(date))} – ${formatShortDate(addDays(weekStart(date), 6))}`
                : formatShortDate(date)}
            </div>
          </div>
          <button className="btn btn-ghost h-9 w-9 px-0" onClick={() => go(addDays(date, step))} aria-label={week ? 'Next week' : 'Next day'}>
            <Icon name="chevron-right" />
          </button>
          {(week ? weekStart(date) !== weekStart(today) : date !== today) && (
            <button className="btn ml-1 px-2 py-1 text-xs" onClick={() => setDate(null)}>
              Today
            </button>
          )}
          <span className="flex-1" />
          <div className="flex rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-800" role="tablist" aria-label="View">
            {(
              [
                ['list', 'List', 'list', 'md:hidden'],
                ['timeline', 'Timeline', 'clock', 'md:hidden'],
                ['day', 'Day', 'sun', 'hidden md:flex'],
                ['week', 'Week', 'calendar', ''],
              ] as const
            ).map(([id, label, icon, show]) => {
              const selected = id === 'week' ? week : !week && (id === 'day' || pane === id)
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={selected}
                  aria-label={label}
                  className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${show} ${
                    selected ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-zinc-500'
                  }`}
                  onClick={() => {
                    setMode(id === 'week' ? 'week' : 'day')
                    if (id === 'list' || id === 'timeline') setPane(id)
                  }}
                >
                  <Icon name={icon} size={14} />
                  {/* On a phone only the selected tab shows its name, so the day title keeps its room. */}
                  <span className={selected ? '' : 'hidden md:inline'}>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              className="hidden h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-zinc-200 sm:block dark:bg-zinc-800"
              role="progressbar"
              aria-label="Tasks done"
              aria-valuemin={0}
              aria-valuemax={shown.total}
              aria-valuenow={shown.done}
            >
              <div
                className="h-full rounded-full bg-indigo-500 transition-[width] duration-300"
                style={{ width: shown.total ? `${(shown.done / shown.total) * 100}%` : 0 }}
              />
            </div>
            <div className="truncate text-xs text-zinc-500" data-testid="day-summary">
              {shown.total ? `${shown.done} of ${shown.total} done` : 'Nothing planned yet'}
              {!week && plannedMin > 0 && ` · ${formatDuration(plannedMin)} left`}
            </div>
            {!week && over > 0 && (
              <span
                className="chip shrink-0 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                title={`${formatDuration(load.minutes)} planned against a ${formatDuration(capacity)} day. Move something to another day, or change the day length in Settings.`}
                data-testid="overload"
              >
                {formatDuration(over)} over
              </span>
            )}
          </div>
          {week && (
            <button className="btn px-2.5" onClick={() => setReviewing(true)} aria-label="Review week" title="Review the week">
              <Icon name="moon" size={15} />
              <span className="hidden sm:inline">Review week</span>
            </button>
          )}
          {!week && (
            <>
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
            </>
          )}
        </div>
      </div>

      <ExamCountdown />

      {week ? (
        <div className="mt-4 min-h-0 flex-1">
          <WeekView date={date} />
        </div>
      ) : (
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
            <>
              {timed.length > 0 && (
                <div className="card" data-testid="planned-timed">
                  {timed.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      hideDate={date}
                      startMin={blockStart.get(t.id)!.start}
                      endMin={blockStart.get(t.id)!.end}
                    />
                  ))}
                </div>
              )}
              {untimed.length > 0 && (
                <section aria-label="No time yet">
                  {timed.length > 0 && (
                    <div className="mt-3 mb-1.5 flex items-center gap-2 text-xs text-zinc-500">
                      No time yet · {untimed.length}
                      <span className="ml-auto text-zinc-400">Tap the clock or drag onto the schedule</span>
                    </div>
                  )}
                  <div className="card" data-testid="planned-untimed">
                    {untimed.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        hideDate={date}
                        actions={blockAction(t)}
                        onReorder={(id, after) => reorderTask(id, t.id, after, untimed)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : empty ? (
            <Empty
              icon="sun"
              title="A clear day."
              testId="empty-day"
              action={
                <button className="btn" onClick={() => setPlanning(true)}>
                  <Icon name="list" size={15} />
                  Pull in older tasks
                </button>
              }
            >
              <p>Type a task in the box above. Days, times and lengths are understood as you type. Try one:</p>
              <div className="mt-3 flex flex-col items-center gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex} className="chip cursor-pointer px-2 py-1 hover:bg-zinc-200 dark:hover:bg-zinc-700" onClick={() => tryExample(ex)}>
                    {ex}
                  </button>
                ))}
              </div>
            </Empty>
          ) : done.length ? (
            <Empty icon="check" title="Everything planned is done." compact>
              Nothing left for this day. The finished tasks are under Done below.
            </Empty>
          ) : (
            <Empty icon="list" title="Nothing planned." compact>
              Add a task above, or use Plan day to pull some in.
            </Empty>
          )}

          {backlog.length > 0 && (
            <section aria-label="Backlog">
              <div className="section-title">
                Backlog · {backlog.length}
                <span className="ml-auto font-normal normal-case">No day yet</span>
              </div>
              <div className="card">
                {(allBacklog ? backlog : backlog.slice(0, BACKLOG_PREVIEW)).map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    testId="backlog-row"
                    actions={
                      <button
                        className="btn px-2 py-1 text-xs"
                        onClick={() => patch('tasks', t.id, { scheduled_date: date })}
                        title={`Plan for ${formatDay(date, today).toLowerCase()}`}
                      >
                        → {formatDay(date, today)}
                      </button>
                    }
                  />
                ))}
                {backlog.length > BACKLOG_PREVIEW && (
                  <button
                    className="w-full cursor-pointer px-3 py-2 text-left text-xs text-zinc-500 hover:text-indigo-600"
                    onClick={() => setAllBacklog(!allBacklog)}
                  >
                    {allBacklog ? 'Show fewer' : `Show all ${backlog.length}`}
                  </button>
                )}
              </div>
            </section>
          )}

          <div className="mt-5">
            <DayHabits date={date} />
          </div>

          {done.length > 0 && (
            <>
              <div className="section-title !mt-0">Done · {done.length}</div>
              <div className="card">
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} hideDate={date} startMin={blockStart.get(t.id)?.start} endMin={blockStart.get(t.id)?.end} />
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
                  onClick={() => scheduleTask(t.id, date)}
                  title="Tap to pick a time, or hold and drag onto the timeline"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TASK_DRAG_TYPE, t.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                >
                  <Icon name="plus" size={12} />
                  {t.title}
                </button>
              ))}
            </div>
          )}
          <div className="section-title !mt-0 hidden md:flex">Schedule</div>
          <div className="min-h-0 flex-1">
            <Timeline dates={[date]} active={pane === 'timeline' || isDesktop} />
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
