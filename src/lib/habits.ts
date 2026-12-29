import { addDays, weekStart } from './dates'

export { weekStart }
import type { Check, Habit } from './types'

/** Whether a check counts as done: any tick, or the daily number reached. */
const reached = (c: Check, target: number | null | undefined): boolean => !target || (c.count ?? 0) >= target

/**
 * Days a habit was done. Duplicate rows for one day count once. A habit with a
 * daily number (`target`) is done only on days the number was reached.
 */
export function checkedDates(checks: Check[], habitId: string, target?: number | null): Set<string> {
  const out = new Set<string>()
  for (const c of checks) if (!c.deleted && c.habit_id === habitId && reached(c, target)) out.add(c.date)
  return out
}

/** Ids of the habits done on a day. */
export function doneOn(checks: Check[], habits: Pick<Habit, 'id' | 'target_count'>[], date: string): Set<string> {
  const targets = new Map(habits.map((h) => [h.id, h.target_count]))
  const out = new Set<string>()
  for (const c of checks) {
    if (!c.deleted && c.date === date && targets.has(c.habit_id) && reached(c, targets.get(c.habit_id))) out.add(c.habit_id)
  }
  return out
}

/** The number logged for a habit on a day (the highest, if two devices each made a row). */
export function countOn(checks: Check[], habitId: string, date: string): number {
  let n = 0
  for (const c of checks) if (!c.deleted && c.habit_id === habitId && c.date === date) n = Math.max(n, c.count ?? 0)
  return n
}

/** Consecutive days ending today, or yesterday when today is not ticked yet. */
export function dailyStreak(dates: Set<string>, today: string): number {
  let day = dates.has(today) ? today : addDays(today, -1)
  let n = 0
  while (dates.has(day)) {
    n++
    day = addDays(day, -1)
  }
  return n
}

const countWeek = (dates: Set<string>, start: string): number => {
  let n = 0
  for (let i = 0; i < 7; i++) if (dates.has(addDays(start, i))) n++
  return n
}

/** Consecutive weeks that met the target. The current week counts once met and never breaks the run. */
export function weeklyStreak(dates: Set<string>, target: number, today: string): number {
  let start = weekStart(today)
  let n = 0
  if (countWeek(dates, start) >= target) n++
  start = addDays(start, -7)
  while (countWeek(dates, start) >= target) {
    n++
    start = addDays(start, -7)
  }
  return n
}

/** Streak in days for an every-day habit, in weeks otherwise. */
export function streak(habit: Habit, dates: Set<string>, today: string): { count: number; unit: 'd' | 'w' } {
  return habit.target_per_week >= 7
    ? { count: dailyStreak(dates, today), unit: 'd' }
    : { count: weeklyStreak(dates, habit.target_per_week, today), unit: 'w' }
}

/** Ticks in the current week, for "2/3 this week". */
export const weekCount = (dates: Set<string>, today: string): number => countWeek(dates, weekStart(today))
