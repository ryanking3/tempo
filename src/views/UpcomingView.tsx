import { useMemo } from 'react'
import { Icon } from '../components/Icon'
import { TaskRow } from '../components/TaskRow'
import { addDays, formatDay, formatShortDate } from '../lib/dates'
import { live, useStore } from '../lib/store'
import { useTasks, useToday, useUi } from '../lib/ui'

const DAYS = 7

export function UpcomingView() {
  const today = useToday()
  const tasks = useTasks()
  const blocks = useStore((s) => s.data.blocks)
  const setDate = useUi((s) => s.setDate)
  const setView = useUi((s) => s.setView)

  /** `date:taskId` → start of the task's block. */
  const blockStart = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of live(blocks)) if (b.task_id) map.set(`${b.date}:${b.task_id}`, b.start_min)
    return map
  }, [blocks])

  const days = useMemo(
    () =>
      Array.from({ length: DAYS }, (_, i) => {
        const date = addDays(today, i + 1)
        return {
          date,
          tasks: tasks
            .filter((t) => !t.done && (t.scheduled_date === date || (t.due_date === date && t.scheduled_date !== date)))
            // Timed tasks first, in time order.
            .sort(
              (a, b) =>
                (blockStart.get(`${date}:${a.id}`) ?? 1440) - (blockStart.get(`${date}:${b.id}`) ?? 1440),
            ),
        }
      }),
    [tasks, today, blockStart],
  )

  return (
    <div>
      <h1 className="text-xl font-semibold">Upcoming</h1>
      <p className="text-xs text-zinc-500">The next {DAYS} days. Open a day to plan it.</p>
      {days.map(({ date, tasks: list }) => (
        <section key={date}>
          <button
            className={`section-title w-full cursor-pointer rounded-md py-1 text-left hover:text-indigo-600 ${list.length ? '' : '!mt-2 opacity-60'}`}
            onClick={() => {
              setDate(date)
              setView('today')
            }}
            aria-label={`Open ${formatDay(date, today)}`}
          >
            <span>
              {formatDay(date, today)}
              {formatDay(date, today) !== formatShortDate(date) && (
                <span className="ml-2 font-normal normal-case">{formatShortDate(date)}</span>
              )}
            </span>
            <span className="ml-auto flex items-center gap-1 font-normal normal-case">
              {list.length ? `${list.length} task${list.length > 1 ? 's' : ''}` : 'Free'}
              <Icon name="chevron-right" size={14} />
            </span>
          </button>
          {list.length > 0 && (
            <div className="card">
              {list.map((t) => (
                <TaskRow key={t.id} task={t} hideDate={date} startMin={blockStart.get(`${date}:${t.id}`)} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
