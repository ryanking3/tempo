import { useMemo } from 'react'
import { formatDay } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { blockTask, live, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { useTasks, useToday, useUi } from '../lib/ui'
import { Modal } from './Modal'

/** Pulls overdue and backlog tasks into a day, then lays the day out on the timeline. */
export function PlanDay({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const tasks = useTasks()
  const areas = useStore((s) => s.data.areas)
  const blocks = useStore((s) => s.data.blocks)
  const patch = useStore((s) => s.patch)

  const { planned } = useMemo(() => partitionDay(tasks, date, today), [tasks, date, today])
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
  const unblocked = useMemo(() => {
    const onTimeline = new Set(live(blocks).filter((b) => b.date === date).map((b) => b.task_id))
    return planned.filter((t) => !onTimeline.has(t.id))
  }, [blocks, planned, date])

  const add = (t: Task) => patch('tasks', t.id, { scheduled_date: date })
  const label = formatDay(date, today)

  const row = (t: Task) => {
    const area = t.area_id ? areas[t.area_id] : undefined
    return (
      <div key={t.id} className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2 last:border-b-0 dark:border-zinc-800">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: area?.color ?? '#a1a1aa' }} />
        <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
        <button className="btn px-2 py-1 text-xs" onClick={() => add(t)}>
          + {label}
        </button>
      </div>
    )
  }

  return (
    <Modal
      title={`Plan ${label.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-xs text-zinc-500">
            {planned.length} planned · {unblocked.length} not on the timeline
          </span>
          <button
            className="btn"
            disabled={!unblocked.length}
            onClick={() => unblocked.forEach((t) => blockTask(t.id, date))}
          >
            Auto-block
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      {overdue.length > 0 && (
        <>
          <div className="section-title !mt-0">Overdue or due · {overdue.length}</div>
          <div className="card">{overdue.map(row)}</div>
        </>
      )}
      <div className={`section-title ${overdue.length ? '' : '!mt-0'}`}>Backlog · {backlog.length}</div>
      {backlog.length ? (
        <div className="card">{backlog.map(row)}</div>
      ) : (
        <p className="text-sm text-zinc-500">No unscheduled tasks.</p>
      )}
    </Modal>
  )
}
