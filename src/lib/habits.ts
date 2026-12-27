import { addDays, parseISODate } from './dates'
import type { Check, Habit } from './types'

/** Days a habit was ticked. Duplicate rows for one day count once. */
export function checkedDates(checks: Check[], habitId: string): Set<string> {
  const out = new Set<string>()
  for (const c of checks) if (!c.deleted && c.habit_id === habitId) out.add(c.date)
  return out
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = parseISODate(iso).getDay()
  return addDays(iso, -((dow + 6) % 7))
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
