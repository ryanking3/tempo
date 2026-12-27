import { useMemo } from 'react'
import { TaskRow } from '../components/TaskRow'
import { addDays, formatDay, formatLongDay } from '../lib/dates'
import { useTasks, useToday, useUi } from '../lib/ui'

const DAYS = 7

export function UpcomingView() {
  const today = useToday()
  const tasks = useTasks()
  const setDate = useUi((s) => s.setDate)
  const setView = useUi((s) => s.setView)

  const days = useMemo(
    () =>
      Array.from({ length: DAYS }, (_, i) => {
        const date = addDays(today, i + 1)
        return {
          date,
          tasks: tasks.filter(
            (t) => !t.done && (t.scheduled_date === date || (t.due_date === date && t.scheduled_date !== date)),
          ),
        }
      }),
    [tasks, today],
  )

  return (
    <div>
      <h1 className="text-lg font-semibold">Upcoming</h1>
      <p className="text-xs text-zinc-500">The next {DAYS} days.</p>
      {days.map(({ date, tasks: list }) => (
        <section key={date}>
          <div className="section-title">
            <span title={formatLongDay(date)}>
              {formatDay(date, today)}
              {list.length > 0 && ` · ${list.length}`}
            </span>
            <button
              className="btn ml-auto px-2 py-0.5 text-xs normal-case"
              onClick={() => {
                setDate(date)
                setView('today')
              }}
            >
              Open day
            </button>
          </div>
          {list.length > 0 && (
            <div className="card">
              {list.map((t) => (
                <TaskRow key={t.id} task={t} hideDate={date} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
