import { useMemo } from 'react'
import { formatDay, formatDuration, formatTime } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { blockTask, live, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { scheduleTask, useTasks, useToday, useUi } from '../lib/ui'
import { Icon } from './Icon'
import { Modal } from './Modal'

/** Pulls overdue and backlog tasks into a day, then lays the day out on the timeline. */
export function PlanDay({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const tasks = useTasks()
  const areas = useStore((s) => s.data.areas)
  const blocks = useStore((s) => s.data.blocks)
  const patch = useStore((s) => s.patch)

  const planned = useMemo(
    () => [...partitionDay(tasks, date, today).planned].sort((a, b) => a.sort - b.sort),
    [tasks, date, today],
  )
  const overdue = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.done &&
          ((t.scheduled_date && t.scheduled_date < today) ||
            (!t.scheduled_date && t.due_date && t.due_date <= date)),
      ),
    [tasks, today, date],
  )
  const backlog = useMemo(() => tasks.filter((t) => !t.done && !t.scheduled_date && !t.due_date), [tasks])
  const blockStart = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of live(blocks)) if (b.date === date && b.task_id) map.set(b.task_id, b.start_min)
    return map
  }, [blocks, date])
  const unblocked = planned.filter((t) => !blockStart.has(t.id))
  const plannedMin = planned.reduce((sum, t) => sum + (t.estimate_min ?? 0), 0)
  const label = formatDay(date, today)

  const dot = (t: Task) => (
    <span
      className="h-2 w-2 shrink-0 rounded-full"
      style={{ background: (t.area_id && areas[t.area_id]?.color) || '#a1a1aa' }}
    />
  )
  const rowClass = 'flex items-center gap-2 border-b border-zinc-100 px-3 py-2 last:border-b-0 dark:border-zinc-800'

  const candidate = (t: Task) => (
    <div key={t.id} className={rowClass}>
      {dot(t)}
      <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
      {t.estimate_min && <span className="chip">{formatDuration(t.estimate_min)}</span>}
      <button className="btn px-2 py-1 text-xs" onClick={() => patch('tasks', t.id, { scheduled_date: date })}>
        + {label}
      </button>
    </div>
  )

  return (
    <Modal
      title={`Plan ${label.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <span className="min-w-0 flex-1 text-xs text-zinc-500">
            {unblocked.length
              ? `${unblocked.length} without a time. Auto-block fits them into free slots.`
              : planned.length
                ? 'Every task has a time.'
                : 'Pick what you will do.'}
          </span>
          <button
            className="btn"
            disabled={!unblocked.length}
            onClick={() => unblocked.forEach((t) => blockTask(t.id, date))}
          >
            <Icon name="clock" size={15} />
            Auto-block
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="section-title !mt-0">
        {label}’s plan · {planned.length}
        {plannedMin > 0 && <span className="ml-auto font-normal normal-case">{formatDuration(plannedMin)} estimated</span>}
      </div>
      {planned.length ? (
        <div className="card">
          {planned.map((t) => (
            <div key={t.id} className={rowClass}>
              {dot(t)}
              <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
              {t.estimate_min && <span className="chip">{formatDuration(t.estimate_min)}</span>}
              {blockStart.has(t.id) ? (
                <span className="chip bg-indigo-50 text-indigo-700 tabular-nums dark:bg-indigo-950 dark:text-indigo-300">
                  {formatTime(blockStart.get(t.id)!)}
                </span>
              ) : (
                <button className="btn px-2 py-1 text-xs" onClick={() => scheduleTask(t.id, date)}>
                  Set time
                </button>
              )}
              <button
                className="btn btn-ghost px-1.5 py-1 text-zinc-400"
                onClick={() => patch('tasks', t.id, { scheduled_date: null })}
                aria-label={`Remove ${t.title} from ${label.toLowerCase()}`}
                title="Not this day"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Nothing yet. Add from the lists below, or type a task in the capture box.</p>
      )}

      {overdue.length > 0 && (
        <>
          <div className="section-title">Overdue or due · {overdue.length}</div>
          <div className="card">{overdue.map(candidate)}</div>
        </>
      )}
      <div className="section-title">Backlog · {backlog.length}</div>
      {backlog.length ? (
        <div className="card">{backlog.map(candidate)}</div>
      ) : (
        <p className="text-sm text-zinc-500">No unscheduled tasks.</p>
      )}
    </Modal>
  )
}
