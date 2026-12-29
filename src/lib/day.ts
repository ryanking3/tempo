import { toISODate } from './dates'
import type { Task } from './types'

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
