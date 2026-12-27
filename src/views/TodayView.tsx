import { useMemo, useState } from 'react'
import { DayHabits } from '../components/DayHabits'
import { Timeline } from '../components/Timeline'
import { TaskRow } from '../components/TaskRow'
import { addDays, formatDay, formatDuration, formatLongDay } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { blockTask, live, reorderTask, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { useTasks, useToday, useUi } from '../lib/ui'

export function TodayView() {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const setDate = useUi((s) => s.setDate)
  const setPlanning = useUi((s) => s.setPlanning)
  const setReviewing = useUi((s) => s.setReviewing)
  const tasks = useTasks()
  const blocks = useStore((s) => s.data.blocks)
  const patch = useStore((s) => s.patch)
  const [pane, setPane] = useState<'list' | 'timeline'>('list')
  const [isDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)

  const { planned, overdue, done } = useMemo(() => {
    const day = partitionDay(tasks, date, today)
    // The day's list is in manual order; drag a row to move it.
    return { ...day, planned: [...day.planned].sort((a, b) => a.sort - b.sort) }
  }, [tasks, date, today])
  const blocked = useMemo(
    () => new Set(live(blocks).filter((b) => b.date === date && b.task_id).map((b) => b.task_id)),
    [blocks, date],
  )
  const plannedMin = planned.reduce((sum, t) => sum + (t.estimate_min ?? 0), 0)
  const go = (d: string) => setDate(d === today ? null : d)

  const blockButton = (t: Task) =>
    blocked.has(t.id) ? (
      <span className="chip" title="On the timeline">
        ◷
      </span>
    ) : (
      <button className="btn px-2 py-1 text-xs" onClick={() => blockTask(t.id, date)} title="Add to timeline">
        ◷ Block
      </button>
    )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn px-2" onClick={() => go(addDays(date, -1))} aria-label="Previous day">
          ‹
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{formatDay(date, today)}</h1>
          <div className="text-xs text-zinc-500">
            {formatLongDay(date)}
            {plannedMin > 0 && ` · ${formatDuration(plannedMin)} planned`}
          </div>
        </div>
        <button className="btn px-2" onClick={() => go(addDays(date, 1))} aria-label="Next day">
          ›
        </button>
        {date !== today && (
          <button className="btn" onClick={() => setDate(null)}>
            Today
          </button>
        )}
        <button className="btn" onClick={() => setReviewing(true)}>
          Review
        </button>
        <button className="btn btn-primary" onClick={() => setPlanning(true)}>
          Plan day
        </button>
      </div>

      <div className="mt-3 flex gap-1 md:hidden" role="tablist">
        {(['list', 'timeline'] as const).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={pane === p}
            className={`btn flex-1 capitalize ${pane === p ? 'btn-primary' : ''}`}
            onClick={() => setPane(p)}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="mt-3 grid min-h-0 flex-1 gap-4 md:grid-cols-2">
        <div className={`min-h-0 overflow-y-auto ${pane === 'list' ? '' : 'hidden md:block'}`}>
          <DayHabits date={date} />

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
                  actions={blockButton(t)}
                  onReorder={(id, after) => reorderTask(id, t.id, after, planned)}
                />
              ))}
            </div>
          ) : (
            <div className="card px-4 py-8 text-center text-sm text-zinc-500">
              Nothing planned. Add a task above or use <b>Plan day</b>.
            </div>
          )}

          {done.length > 0 && (
            <>
              <div className="section-title">Done · {done.length}</div>
              <div className="card">
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} hideDate={date} />
                ))}
              </div>
            </>
          )}
        </div>

        <div className={`min-h-0 ${pane === 'timeline' ? '' : 'hidden md:block'}`}>
          <Timeline date={date} active={pane === 'timeline' || isDesktop} />
        </div>
      </div>
    </div>
  )
}
