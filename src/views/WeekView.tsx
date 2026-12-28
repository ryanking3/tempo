import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { InlineAdd } from '../components/InlineAdd'
import { TASK_DRAG_TYPE } from '../components/TaskRow'
import { addDays, formatShortDate, formatTime, parseISODate, weekStart } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { addTask, live, moveTaskToDay, toggleTask, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { useTasks, useToday, useUi } from '../lib/ui'
import { undoable } from '../lib/undo'

function WeekTask({ task, startMin }: { task: Task; startMin?: number }) {
  const area = useStore((s) => (task.area_id ? s.data.areas[task.area_id] : undefined))
  const editTask = useUi((s) => s.editTask)
  return (
    <div
      className="flex items-start gap-2 border-b border-zinc-100 px-2 py-1.5 last:border-b-0 dark:border-zinc-800"
      draggable={!task.done}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      data-testid="week-task"
    >
      <button
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onClick={() =>
          task.done ? toggleTask(task.id) : undoable(`Completed “${task.title}”`, () => toggleTask(task.id))
        }
        className="-m-1.5 shrink-0 cursor-pointer p-1.5"
      >
        <span
          className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded-full border-[1.5px] ${
            task.done ? 'border-indigo-500 bg-indigo-500 text-white' : 'border-zinc-300 text-transparent dark:border-zinc-600'
          }`}
          style={!task.done && area ? { borderColor: area.color } : undefined}
        >
          <Icon name="check" size={10} />
        </span>
      </button>
      <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => editTask(task.id)}>
        <div className={`line-clamp-2 text-xs break-words ${task.done ? 'text-zinc-400 line-through' : ''}`}>
          {task.title}
        </div>
        {startMin !== undefined && (
          <div className="text-[10px] text-indigo-600 tabular-nums dark:text-indigo-300">{formatTime(startMin)}</div>
        )}
      </button>
    </div>
  )
}

/** Seven columns, Monday to Sunday. Drag a task to another day to move it. */
export function WeekView({ date }: { date: string }) {
  const today = useToday()
  const tasks = useTasks()
  const blocks = useStore((s) => s.data.blocks)
  const areaFilter = useStore((s) => s.settings.areaFilter)
  const setDate = useUi((s) => s.setDate)
  const setMode = useUi((s) => s.setMode)
  const [dropDay, setDropDay] = useState<string | null>(null)
  const todayColumn = useRef<HTMLElement>(null)
  const start = weekStart(date)

  /** `date:taskId` → start of the task's block that day. */
  const blockStart = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of live(blocks)) if (b.task_id) map.set(`${b.date}:${b.task_id}`, b.start_min)
    return map
  }, [blocks])

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(start, i)
        const { planned, done } = partitionDay(tasks, day, today)
        const time = (t: Task) => blockStart.get(`${day}:${t.id}`) ?? 1440
        // Timed tasks first, in time order; the rest keep their manual order.
        const open = [...planned].sort((a, b) => time(a) - time(b) || a.sort - b.sort)
        return { day, open, done }
      }),
    [tasks, start, today, blockStart],
  )

  // On a phone the columns scroll sideways: start at today.
  useEffect(() => {
    todayColumn.current?.scrollIntoView({ inline: 'start', block: 'nearest' })
  }, [start])

  return (
    <div
      className="grid h-full min-h-0 snap-x snap-mandatory auto-cols-[78%] grid-flow-col gap-3 overflow-x-auto md:auto-cols-fr md:overflow-x-visible"
      data-testid="week"
    >
      {days.map(({ day, open, done }) => {
        const isToday = day === today
        return (
          <section
            key={day}
            ref={isToday ? todayColumn : undefined}
            className={`flex min-h-0 min-w-0 snap-start flex-col rounded-xl ${
              dropDay === day ? 'bg-indigo-500/10 ring-2 ring-indigo-400' : ''
            }`}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(TASK_DRAG_TYPE)) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              setDropDay(day)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropDay(null)
            }}
            onDrop={(e) => {
              const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
              setDropDay(null)
              if (!id) return
              e.preventDefault()
              moveTaskToDay(id, day)
            }}
            aria-label={formatShortDate(day)}
            data-testid="week-day"
          >
            <button
              className="flex w-full cursor-pointer items-baseline gap-1.5 rounded-md px-2 py-1 text-left hover:text-indigo-600"
              onClick={() => {
                setDate(day === today ? null : day)
                setMode('day')
              }}
              title="Open this day"
            >
              <span className={`text-xs font-semibold uppercase ${isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500'}`}>
                {parseISODate(day).toLocaleDateString(undefined, { weekday: 'short' })}
              </span>
              <span
                className={`rounded-full px-1.5 text-sm font-semibold tabular-nums ${
                  isToday ? 'bg-indigo-600 text-white' : ''
                }`}
              >
                {parseISODate(day).getDate()}
              </span>
              {open.length > 0 && <span className="ml-auto text-[10px] text-zinc-400">{open.length}</span>}
            </button>
            <div className="card mt-1 min-h-0 flex-1 overflow-y-auto">
              {open.map((t) => (
                <WeekTask key={t.id} task={t} startMin={blockStart.get(`${day}:${t.id}`)} />
              ))}
              {done.map((t) => (
                <WeekTask key={t.id} task={t} />
              ))}
              <InlineAdd
                placeholder="Add…"
                label={`Add to ${formatShortDate(day)}`}
                onAdd={(title) => addTask({ title, scheduled_date: day, area_id: areaFilter })}
              />
            </div>
          </section>
        )
      })}
    </div>
  )
}
