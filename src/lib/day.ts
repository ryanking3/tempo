import { toISODate } from './dates'
import type { Block, Task } from './types'

/** Splits tasks into what belongs to a day, what is overdue, and what was finished that day. */
export function partitionDay(tasks: Task[], date: string, today: string) {
  const planned: Task[] = []
  const overdue: Task[] = []
  const done: Task[] = []
  for (const t of tasks) {
    if (t.done) {
      if (t.done_at && toISODate(new Date(t.done_at)) === date) done.push(t)
    } else if (t.scheduled_date === date || (t.due_date === date && !t.scheduled_date)) {
      planned.push(t)
    } else if (
      date === today &&
      ((t.scheduled_date && t.scheduled_date < date) || (!t.scheduled_date && t.due_date && t.due_date < date))
    ) {
      overdue.push(t)
    }
  }
  return { planned, overdue, done }
}

/** Start and end of a task's time block, in minutes from midnight. */
export interface Slot {
  start: number
  end: number
}

/**
 * Splits a day's tasks into those with a time block, in time order, and the
 * rest, left in the order given.
 */
export function splitByTime<T extends { id: string }>(tasks: T[], slots: Map<string, Slot>): { timed: T[]; untimed: T[] } {
  const timed = tasks
    .filter((t) => slots.has(t.id))
    .sort((a, b) => slots.get(a.id)!.start - slots.get(b.id)!.start || slots.get(a.id)!.end - slots.get(b.id)!.end)
  return { timed, untimed: tasks.filter((t) => !slots.has(t.id)) }
}

export interface Load {
  /** Minutes the day's open work takes. */
  minutes: number
  /** Open tasks with neither a time block nor an estimate, which the total cannot count. */
  unsized: number
}

/**
 * How much is planned for a day: each open task at the length of its time
 * block, or its estimate when it has none, plus blocks that are not tasks
 * (meetings, lunch, habits).
 */
export function dayLoad(planned: Task[], blocks: Block[]): Load {
  const byTask = new Map<string, number>()
  let minutes = 0
  for (const b of blocks) {
    if (b.deleted) continue
    if (b.task_id) byTask.set(b.task_id, (byTask.get(b.task_id) ?? 0) + b.duration_min)
    else minutes += b.duration_min
  }
  let unsized = 0
  for (const t of planned) {
    const length = byTask.get(t.id) ?? t.estimate_min
    if (length) minutes += length
    else unsized++
  }
  return { minutes, unsized }
}
