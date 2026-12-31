import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatDay, formatWeek, weekStart, weekdayIndex } from '../dates'
import { dailyStreak, weekCount, weeklyStreak } from '../habits'
import { parseCapture } from '../parse'
import { nextDate, nextDateAfter } from '../recurrence'
import { countdown, reviewDates } from '../study'

// 2026-12-31 is a Thursday; its week runs Monday 28 December to Sunday 3 January.
const EVE = '2026-12-31'
const NEW_YEAR = '2027-01-01'

describe('dates across the new year', () => {
  it('steps over the boundary both ways', () => {
    expect(addDays(EVE, 1)).toBe(NEW_YEAR)
    expect(addDays(NEW_YEAR, -1)).toBe(EVE)
    expect(daysBetween(EVE, NEW_YEAR)).toBe(1)
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365)
    expect(daysBetween('2028-01-01', '2029-01-01')).toBe(366)
  })

  it('keeps one week together across two years', () => {
    expect(weekStart(NEW_YEAR)).toBe('2026-12-28')
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(weekStart('2027-01-04')).toBe('2027-01-04')
    expect(weekdayIndex(NEW_YEAR)).toBe(4)
    expect(formatWeek('2027-01-02', EVE)).toBe('This week')
    expect(formatWeek('2027-01-04', EVE)).toBe('Next week')
    expect(formatWeek(EVE, '2027-01-04')).toBe('Last week')
  })

  it('names the days either side', () => {
    expect(formatDay(NEW_YEAR, EVE)).toBe('Tomorrow')
    expect(formatDay(EVE, NEW_YEAR)).toBe('Yesterday')
  })

  it('shows the year only when the day alone would be unclear', () => {
    // Next week is in another year, but nobody needs telling.
    expect(formatDay('2027-01-05', EVE)).not.toMatch(/2027/)
    expect(formatDay('2026-12-20', '2027-01-02')).not.toMatch(/2026/)
    // A year and more out, "5 Jan" would read as next week.
    expect(formatDay('2028-01-05', EVE)).toMatch(/2028/)
    expect(formatDay('2025-12-30', EVE)).toMatch(/2025/)
  })
})

describe('capture on New Year’s Eve', () => {
  const on = (text: string, today = EVE) => parseCapture(text, [], today)

  it.each([
    ['Call tomorrow', NEW_YEAR],
    ['Call day after tomorrow', '2027-01-02'],
    ['Call in 3 days', '2027-01-03'],
    ['Call fri', NEW_YEAR],
    ['Call this fri', NEW_YEAR],
    ['Call next fri', '2027-01-08'],
    ['Call mon', '2027-01-04'],
    ['Call thu', '2027-01-07'],
    ['Call next week', '2027-01-04'],
    ['Call this weekend', '2027-01-02'],
    ['Call next weekend', '2027-01-09'],
    ['Call next month', NEW_YEAR],
    ['Call in a month', '2027-01-31'],
    ['Call in 2 months', '2027-02-28'],
    ['Call eow', NEW_YEAR],
    ['Call eom', EVE],
    ['Call 5 jan', '2027-01-05'],
    ['Call jan 1', NEW_YEAR],
    ['Call 1st of january', NEW_YEAR],
    ['Call 31 dec', EVE],
    ['Call 30 dec', '2027-12-30'],
    ['Call on 1/1', NEW_YEAR],
    ['Call 1/1/27', NEW_YEAR],
    ['Call 29 feb', '2028-02-29'],
  ])('"%s" -> %s', (text, date) => {
    expect(on(text)).toMatchObject({ title: 'Call', scheduled_date: date })
  })

  it.each([
    ['Pay by the 5th', EVE, '2027-01-05'],
    ['Pay by the 31st', EVE, EVE],
    ['Pay by 5 jan', EVE, '2027-01-05'],
    // No 30 February: the next 30th is in March.
    ['Pay by the 30th', '2027-01-31', '2027-03-30'],
    ['Pay by the 31st', '2027-04-01', '2027-05-31'],
  ])('"%s" on %s is due %s', (text, today, date) => {
    expect(on(text, today)).toMatchObject({ title: 'Pay', due_date: date })
  })

  it('reads the same words a day later in the new year', () => {
    expect(on('Call 31 dec', NEW_YEAR).scheduled_date).toBe('2027-12-31')
    expect(on('Call 1 jan', NEW_YEAR).scheduled_date).toBe(NEW_YEAR)
    expect(on('Call eom', NEW_YEAR).scheduled_date).toBe('2027-01-31')
  })
})

describe('repeats across the new year', () => {
  it.each([
    ['daily', EVE, NEW_YEAR],
    ['weekly', EVE, '2027-01-07'],
    ['weekdays', EVE, NEW_YEAR],
    ['weekdays', NEW_YEAR, '2027-01-04'],
    ['monthly', EVE, '2027-01-31'],
    ['monthly', '2026-12-15', '2027-01-15'],
    ['monthly', '2027-01-31', '2027-02-28'],
  ] as const)('%s from %s -> %s', (rule, from, next) => expect(nextDate(from, rule)).toBe(next))

  it('skips to the new year when a task is finished late', () => {
    expect(nextDateAfter('2026-12-20', 'weekly', NEW_YEAR)).toBe('2027-01-03')
    expect(nextDateAfter('2026-11-30', 'monthly', NEW_YEAR)).toBe('2027-01-30')
  })
})

describe('habit streaks across the new year', () => {
  const run = (from: string, days: number) => new Set(Array.from({ length: days }, (_, i) => addDays(from, i)))

  it('counts a daily run through midnight on the 31st', () => {
    const dates = run('2026-12-29', 4) // 29 Dec to 1 Jan
    expect(dailyStreak(dates, NEW_YEAR)).toBe(4)
    // Not ticked yet on the 2nd: the run still stands.
    expect(dailyStreak(dates, '2027-01-02')).toBe(4)
    expect(dailyStreak(dates, '2027-01-03')).toBe(0)
  })

  it('counts ticks on both sides of the year in one week', () => {
    const dates = new Set(['2026-12-28', '2026-12-30', '2027-01-02'])
    expect(weekCount(dates, EVE)).toBe(3)
    expect(weekCount(dates, '2027-01-03')).toBe(3)
    expect(weekCount(dates, '2027-01-04')).toBe(0)
  })

  it('carries a weekly run into January', () => {
    const dates = new Set(['2026-12-21', '2026-12-23', '2026-12-29', '2027-01-01', '2027-01-04', '2027-01-05'])
    expect(weeklyStreak(dates, 2, '2027-01-06')).toBe(3)
  })
})

describe('study dates across the new year', () => {
  it('spaces reviews into January', () => {
    expect(reviewDates('2026-12-30', null)).toEqual(['2026-12-31', '2027-01-02', '2027-01-06', '2027-01-13'])
    expect(reviewDates('2026-12-30', '2027-01-06')).toEqual(['2026-12-31', '2027-01-02'])
  })

  it('counts down to an exam in January', () => {
    expect(countdown('2027-01-12', EVE)).toBe('in 12 days')
    expect(countdown(NEW_YEAR, EVE)).toBe('tomorrow')
    expect(countdown(EVE, '2027-01-02')).toBe('2 days ago')
  })
})
