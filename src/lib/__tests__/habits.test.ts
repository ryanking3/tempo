import { describe, expect, it } from 'vitest'
import { checkedDates, countOn, dailyStreak, doneOn, streak, weekCount, weeklyStreak, weekStart } from '../habits'
import type { Check, Habit } from '../types'

// 2026-12-27 is a Sunday; its week starts Monday 2026-12-21.
const TODAY = '2026-12-27'
const set = (...dates: string[]) => new Set(dates)
const check = (habit_id: string, date: string, deleted = false): Check => ({
  id: `${habit_id}-${date}-${deleted}`,
  habit_id,
  date,
  deleted,
  count: null,
  updated_at: '',
})
const habit = (target_per_week: number): Habit => ({
  id: 'h',
  name: 'Run',
  routine_id: null,
  target_per_week,
  duration_min: null,
  target_count: null,
  sort: 0,
  archived: false,
  deleted: false,
  updated_at: '',
})

describe('checkedDates', () => {
  it('collects one habit\'s live ticks, counting a duplicated day once', () => {
    const checks = [
      check('a', '2026-12-26'),
      check('a', '2026-12-26'),
      check('a', '2026-12-25', true),
      check('b', '2026-12-27'),
    ]
    expect([...checkedDates(checks, 'a')]).toEqual(['2026-12-26'])
  })
})

describe('weekStart', () => {
  it.each([
    ['2026-12-27', '2026-12-21'],
    ['2026-12-21', '2026-12-21'],
    ['2026-12-23', '2026-12-21'],
    ['2026-12-28', '2026-12-28'],
  ])('%s -> %s', (date, monday) => expect(weekStart(date)).toBe(monday))
})

describe('dailyStreak', () => {
  it.each([
    ['nothing ticked', set(), 0],
    ['today only', set('2026-12-27'), 1],
    ['three days ending today', set('2026-12-25', '2026-12-26', '2026-12-27'), 3],
    ['today not ticked yet keeps yesterday\'s run', set('2026-12-25', '2026-12-26'), 2],
    ['a gap ends the run', set('2026-12-24', '2026-12-26', '2026-12-27'), 2],
    ['missed yesterday and today', set('2026-12-24', '2026-12-25'), 0],
  ])('%s', (_name, dates, expected) => expect(dailyStreak(dates, TODAY)).toBe(expected))
})

describe('weeklyStreak', () => {
  const lastWeek = ['2026-12-14', '2026-12-16', '2026-12-18']
  const thisWeek = ['2026-12-21', '2026-12-23', '2026-12-25']
  it.each([
    ['this week met, last week met', set(...lastWeek, ...thisWeek), 2],
    ['this week not met yet does not break the run', set(...lastWeek, '2026-12-21'), 1],
    ['only this week met', set(...thisWeek), 1],
    ['a missed week ends the run', set('2026-12-07', '2026-12-08', '2026-12-09', ...thisWeek), 1],
    ['nothing', set(), 0],
  ])('%s', (_name, dates, expected) => expect(weeklyStreak(dates, 3, TODAY)).toBe(expected))
})

describe('streak / weekCount', () => {
  it('counts days for an every-day habit and weeks otherwise', () => {
    const dates = set('2026-12-21', '2026-12-23', '2026-12-26', '2026-12-27')
    expect(streak(habit(7), dates, TODAY)).toEqual({ count: 2, unit: 'd' })
    expect(streak(habit(3), dates, TODAY)).toEqual({ count: 1, unit: 'w' })
    expect(weekCount(dates, TODAY)).toBe(4)
  })
})

describe('habits with a daily number', () => {
  const counted = (date: string, count: number | null): Check => ({ ...check('h', date), id: `${date}-${count}`, count })
  const checks = [counted('2026-12-26', 40), counted('2026-12-27', 12), counted('2026-12-27', 25), counted('2026-12-25', null)]

  it('counts a day only when the number was reached', () => {
    expect([...checkedDates(checks, 'h', 40)]).toEqual(['2026-12-26'])
    // Without a number every tick counts.
    expect(checkedDates(checks, 'h').size).toBe(3)
  })

  it('reads the highest number logged for a day', () => {
    expect(countOn(checks, 'h', '2026-12-27')).toBe(25)
    expect(countOn(checks, 'h', '2026-12-20')).toBe(0)
  })

  it('lists the habits done on a day', () => {
    const habits = [{ id: 'h', target_count: 40 }, { id: 'plain', target_count: null }]
    const all = [...checks, check('plain', '2026-12-27'), check('gone', '2026-12-27')]
    expect([...doneOn(all, habits, '2026-12-27')]).toEqual(['plain'])
    expect([...doneOn(all, habits, '2026-12-26')]).toEqual(['h'])
  })
})
