import { addDays, parseISODate, toISODate } from './dates'
import type { Recurrence } from './types'

/** The occurrence after `from` for a rule. */
export function nextDate(from: string, rule: Recurrence): string {
  switch (rule) {
    case 'daily':
      return addDays(from, 1)
    case 'weekly':
      return addDays(from, 7)
    case 'weekdays': {
      let d = addDays(from, 1)
      while ([0, 6].includes(parseISODate(d).getDay())) d = addDays(d, 1)
      return d
    }
    case 'monthly': {
      const d = parseISODate(from)
      const day = d.getDate()
      const target = new Date(d.getFullYear(), d.getMonth() + 1, 1)
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
      target.setDate(Math.min(day, last))
      return toISODate(target)
    }
  }
}

/** The first occurrence after `from` that is also after `today` (for tasks completed late). */
export function nextDateAfter(from: string, rule: Recurrence, today: string): string {
  let d = nextDate(from, rule)
  while (d <= today) d = nextDate(d, rule)
  return d
}
