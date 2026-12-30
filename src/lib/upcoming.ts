import { addDays, weekStart } from './dates'
import { dayLoad, type Load } from './day'
import type { Block, Exam, Task } from './types'

export interface DayAhead {
  date: string
  /** Open tasks planned for or due on the day, timed ones first in time order. */
  tasks: Task[]
  /** Blocks that are not tasks: meetings, habits given a time. In time order. */
  events: Block[]
  exams: Exam[]
  load: Load
}

export interface Ahead {
  /** Open tasks whose day has passed. */
  overdue: Task[]
  days: DayAhead[]
  /** Everything dated after the last day shown, by week (its Monday). */
  later: { week: string; tasks: Task[] }[]
  /** Open tasks with no day and no deadline. */
  undated: Task[]
}

/** The day a task belongs to: the one it is planned for, else its deadline. */
const dayOf = (t: Task): string | null => t.scheduled_date ?? t.due_date

/** Everything still to do, laid out from tomorrow on. */
export function lookAhead(tasks: Task[], blocks: Block[], exams: Exam[], today: string, span = 7): Ahead {
  const open = tasks.filter((t) => !t.done && !t.deleted)
  const liveBlocks = blocks.filter((b) => !b.deleted)
  const last = addDays(today, span)

  const days = Array.from({ length: span }, (_, i): DayAhead => {
    const date = addDays(today, i + 1)
    const dayBlocks = liveBlocks.filter((b) => b.date === date)
    const start = new Map<string, number>()
    for (const b of dayBlocks) if (b.task_id) start.set(b.task_id, Math.min(b.start_min, start.get(b.task_id) ?? 1440))
    const planned = open.filter((t) => dayOf(t) === date)
    // A task planned for an earlier day shows again on the day it is due.
    const due = open.filter((t) => t.due_date === date && t.scheduled_date !== null && t.scheduled_date !== date)
    return {
      date,
      tasks: [...planned, ...due].sort((a, b) => (start.get(a.id) ?? 1440) - (start.get(b.id) ?? 1440)),
      events: dayBlocks.filter((b) => !b.task_id).sort((a, b) => a.start_min - b.start_min),
      exams: exams.filter((e) => !e.deleted && e.date === date),
      load: dayLoad(planned, dayBlocks),
    }
  })

  const weeks = new Map<string, Task[]>()
  for (const t of open) {
    const day = dayOf(t)
    if (!day || day <= last) continue
    const week = weekStart(day)
    weeks.set(week, [...(weeks.get(week) ?? []), t])
  }

  return {
    overdue: open.filter((t) => {
      const day = dayOf(t)
      return day !== null && day < today
    }),
    days,
    later: [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, list]) => ({ week, tasks: list.sort((a, b) => dayOf(a)!.localeCompare(dayOf(b)!)) })),
    undated: open.filter((t) => dayOf(t) === null),
  }
}
