import { useMemo } from 'react'
import { addDays, formatDay, formatDuration } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { live, toggleCheck, toggleTask, useStore } from '../lib/store'
import { useTasks, useToday, useUi } from '../lib/ui'
import { undoable } from '../lib/undo'
import { Modal } from './Modal'

/** End-of-day review: what got done, and where each unfinished task goes. */
export function ReviewDay({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const tasks = useTasks({ ignoreFilter: true })
  const habitsTable = useStore((s) => s.data.habits)
  const checks = useStore((s) => s.data.checks)
  const patch = useStore((s) => s.patch)

  const { planned, overdue, done } = useMemo(() => partitionDay(tasks, date, today), [tasks, date, today])
  const left = useMemo(() => [...overdue, ...planned], [overdue, planned])
  const ticked = useMemo(
    () => new Set(live(checks).filter((c) => c.date === date).map((c) => c.habit_id)),
    [checks, date],
  )
  const habits = useMemo(() => live(habitsTable).filter((h) => !h.archived), [habitsTable])
  const missed = habits.filter((h) => !ticked.has(h.id))
  const focused = done.reduce((sum, t) => sum + (t.spent_min ?? 0), 0)
  const next = addDays(date, 1)
  const nextLabel = formatDay(next, today)

  return (
    <Modal
      title={`Review ${formatDay(date, today).toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <button
            className="btn"
            disabled={!left.length}
            onClick={() =>
              undoable(`Moved ${left.length} to ${nextLabel.toLowerCase()}`, () =>
                left.forEach((t) => patch('tasks', t.id, { scheduled_date: next })),
              )
            }
          >
            Move all to {nextLabel.toLowerCase()}
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2 text-center" data-testid="review-summary">
        {[
          [done.length, 'done'],
          [left.length, 'left'],
          [habits.length ? `${habits.length - missed.length}/${habits.length}` : '–', 'habits'],
        ].map(([value, label]) => (
          <div key={label} className="card py-3">
            <div className="text-xl font-semibold">{value}</div>
            <div className="text-xs text-zinc-500">{label}</div>
          </div>
        ))}
      </div>
      {focused > 0 && <p className="mt-2 text-center text-xs text-zinc-500">{formatDuration(focused)} of focus logged on finished tasks</p>}

      <div className="section-title">Unfinished · {left.length}</div>
      {left.length ? (
        <div className="card">
          {left.map((t) => (
            <div key={t.id} className="flex flex-col gap-1 border-b border-zinc-100 px-3 py-2 last:border-b-0 sm:flex-row sm:items-center sm:gap-1.5 dark:border-zinc-800">
              <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
              <div className="flex shrink-0 items-center justify-end gap-1.5">
              <button className="btn btn-ghost px-2 py-1 text-xs text-zinc-500" onClick={() => toggleTask(t.id)}>
                Done
              </button>
              <button
                className="btn btn-ghost px-2 py-1 text-xs text-zinc-500"
                title="Remove the date; it stays in its area"
                onClick={() => patch('tasks', t.id, { scheduled_date: null })}
              >
                Backlog
              </button>
              <button className="btn px-2 py-1 text-xs" onClick={() => patch('tasks', t.id, { scheduled_date: next })}>
                → {nextLabel}
              </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Everything planned is done.</p>
      )}

      {missed.length > 0 && (
        <>
          <div className="section-title">Habits not ticked · {missed.length}</div>
          <div className="flex flex-wrap gap-1.5">
            {missed.map((h) => (
              <button key={h.id} className="btn px-2 py-1 text-xs" onClick={() => toggleCheck(h.id, date)}>
                ✓ {h.name}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
