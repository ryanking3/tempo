import { useMemo, useState } from 'react'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { InlineAdd } from '../components/InlineAdd'
import { TaskRow } from '../components/TaskRow'
import { formatDay, formatDuration, formatShortDate, formatTime, formatWeek, nowMinutes } from '../lib/dates'
import { parseCapture } from '../lib/parse'
import { capture, live, useStore } from '../lib/store'
import type { Block } from '../lib/types'
import { useAreas, useTasks, useToday, useUi } from '../lib/ui'
import { lookAhead, type DayAhead } from '../lib/upcoming'

const DAYS = 7
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Everything still to do after today: what slipped, the next week day by day, then the rest. */
export function UpcomingView() {
  const today = useToday()
  const tasks = useTasks()
  const areas = useAreas()
  const blocksTable = useStore((s) => s.data.blocks)
  const examsTable = useStore((s) => s.data.exams)
  const habits = useStore((s) => s.data.habits)
  const studyMode = useStore((s) => s.settings.studyMode)
  const capacity = useStore((s) => s.settings.capacityMin)
  const areaFilter = useStore((s) => s.settings.areaFilter)
  const patch = useStore((s) => s.patch)
  const setDate = useUi((s) => s.setDate)
  const setView = useUi((s) => s.setView)
  const [showUndated, setShowUndated] = useState(false)

  const blocks = useMemo(() => live(blocksTable), [blocksTable])
  const ahead = useMemo(
    () => lookAhead(tasks, blocks, studyMode ? live(examsTable) : [], today, DAYS),
    [tasks, blocks, examsTable, studyMode, today],
  )
  /** `date:taskId` → the task's time on that day. */
  const slots = useMemo(() => {
    const map = new Map<string, { start: number; end: number }>()
    for (const b of blocks) if (b.task_id) map.set(`${b.date}:${b.task_id}`, { start: b.start_min, end: b.start_min + b.duration_min })
    return map
  }, [blocks])

  const open = (date: string) => {
    setDate(date)
    setView('today')
  }
  const add = (text: string, date: string) =>
    capture(parseCapture(text, areas, today, nowMinutes()), { scheduled_date: date, area_id: areaFilter })
  const eventName = (b: Block) => (b.habit_id && habits[b.habit_id]?.name) || b.label || 'Time block'

  const inWeek = ahead.days.reduce((sum, d) => sum + d.tasks.length, 0)
  const nothing = !inWeek && !ahead.overdue.length && !ahead.later.length && ahead.days.every((d) => !d.events.length && !d.exams.length)

  const summary = (d: DayAhead) => {
    const parts = []
    if (d.tasks.length) parts.push(plural(d.tasks.length, 'task'))
    if (d.load.minutes) parts.push(formatDuration(d.load.minutes))
    return parts.join(' · ') || (d.events.length || d.exams.length ? '' : 'Free')
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">Upcoming</h1>
      <p className="text-xs text-zinc-500" data-testid="upcoming-summary">
        {inWeek ? `${plural(inWeek, 'task')} in the next ${DAYS} days` : `Nothing planned for the next ${DAYS} days`}
        {ahead.overdue.length > 0 && ` · ${ahead.overdue.length} overdue`}
        {ahead.undated.length > 0 && ` · ${ahead.undated.length} with no date`}
      </p>

      {nothing && (
        <div className="mt-3">
          <Empty icon="calendar" title="Nothing ahead yet" compact>
            Add to a day below, or name the day as you capture a task: <b>Call dentist friday at 3pm</b>.
          </Empty>
        </div>
      )}

      {ahead.overdue.length > 0 && (
        <section aria-label="Overdue">
          <div className="section-title text-red-600 dark:text-red-400">
            Overdue · {ahead.overdue.length}
            <button
              className="ml-auto cursor-pointer font-normal normal-case hover:text-indigo-600"
              onClick={() => ahead.overdue.forEach((t) => patch('tasks', t.id, { scheduled_date: today }))}
            >
              Move to today
            </button>
          </div>
          <div className="card">
            {ahead.overdue.map((t) => (
              <TaskRow key={t.id} task={t} testId="overdue-row" />
            ))}
          </div>
        </section>
      )}

      {ahead.days.map((d) => {
        const busy = d.tasks.length > 0 || d.events.length > 0 || d.exams.length > 0
        const over = capacity > 0 && d.load.minutes > capacity
        const name = formatDay(d.date, today)
        return (
          <section key={d.date} data-testid="upcoming-day">
            <button
              className={`section-title w-full cursor-pointer rounded-md py-1 text-left hover:text-indigo-600 ${busy ? '' : '!mt-3 opacity-70'}`}
              onClick={() => open(d.date)}
              aria-label={`Open ${name}`}
            >
              <span>
                {name}
                {name !== formatShortDate(d.date) && <span className="ml-2 font-normal normal-case">{formatShortDate(d.date)}</span>}
              </span>
              <span className={`ml-auto flex items-center gap-1 font-normal normal-case ${over ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                {summary(d)}
                {over && ' · over'}
                <Icon name="chevron-right" size={14} />
              </span>
            </button>
            {busy && (
              <div className="card">
                {d.exams.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-indigo-600 dark:text-indigo-300">
                    <Icon name="cap" size={15} />
                    Exam: {e.name}
                  </div>
                ))}
                {d.events.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 px-3 py-1.5 text-sm text-zinc-500" data-testid="upcoming-event">
                    <span className="shrink-0 text-xs tabular-nums">
                      {formatTime(b.start_min)}–{formatTime(b.start_min + b.duration_min)}
                    </span>
                    <span className="truncate">{eventName(b)}</span>
                  </div>
                ))}
                {d.tasks.map((t) => {
                  const slot = slots.get(`${d.date}:${t.id}`)
                  return <TaskRow key={t.id} task={t} hideDate={d.date} startMin={slot?.start} endMin={slot?.end} />
                })}
              </div>
            )}
            <InlineAdd placeholder={`Add to ${name}…`} onAdd={(text) => add(text, d.date)} />
          </section>
        )
      })}

      {ahead.later.map(({ week, tasks: list }) => (
        <section key={week} data-testid="upcoming-later">
          <div className="section-title">
            {formatWeek(week, today)}
            <span className="ml-auto font-normal normal-case">{plural(list.length, 'task')}</span>
          </div>
          <div className="card">
            {list.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </div>
        </section>
      ))}

      {ahead.undated.length > 0 && (
        <section aria-label="No date">
          <button
            className="section-title w-full cursor-pointer rounded-md py-1 text-left hover:text-indigo-600"
            onClick={() => setShowUndated(!showUndated)}
            aria-expanded={showUndated}
          >
            No date · {ahead.undated.length}
            <span className="ml-auto flex items-center gap-1 font-normal normal-case">
              {showUndated ? 'Hide' : 'Show'}
              <Icon name={showUndated ? 'chevron-down' : 'chevron-right'} size={14} />
            </span>
          </button>
          {showUndated && (
            <div className="card">
              {ahead.undated.map((t) => (
                <TaskRow key={t.id} task={t} testId="undated-row" />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
