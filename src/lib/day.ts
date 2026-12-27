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
