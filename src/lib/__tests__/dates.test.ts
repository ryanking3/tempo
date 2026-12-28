import { describe, expect, it } from 'vitest'
import { addDays, formatDuration, formatTime, formatWeek, weekStart } from '../dates'

// 2026-12-27 is a Sunday; its week starts Monday 2026-12-21.
const TODAY = '2026-12-27'

describe('addDays', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-12-27', 0, '2026-12-27'],
  ])('%s %+i -> %s', (from, n, expected) => expect(addDays(from, n)).toBe(expected))
})

describe('formatTime / formatDuration', () => {
  it.each([
    [0, '00:00'],
    [570, '09:30'],
    [1439, '23:59'],
    [1440, '00:00'],
  ])('formatTime(%i) -> %s', (min, expected) => expect(formatTime(min)).toBe(expected))

  it.each([
    [15, '15m'],
    [60, '1h'],
    [75, '1h 15m'],
    [240, '4h'],
  ])('formatDuration(%i) -> %s', (min, expected) => expect(formatDuration(min)).toBe(expected))
})

describe('weekStart', () => {
  it.each([
    ['2026-12-27', '2026-12-21'],
    ['2026-12-21', '2026-12-21'],
    ['2026-12-28', '2026-12-28'],
    ['2027-01-01', '2026-12-28'],
  ])('%s -> %s', (date, monday) => expect(weekStart(date)).toBe(monday))
})

describe('formatWeek', () => {
  it.each([
    ['2026-12-23', 'This week'],
    ['2026-12-27', 'This week'],
    ['2026-12-28', 'Next week'],
    ['2026-12-14', 'Last week'],
  ])('%s -> %s', (date, expected) => expect(formatWeek(date, TODAY)).toBe(expected))

  it('names other weeks by their Monday', () => {
    expect(formatWeek('2027-01-06', TODAY)).toMatch(/^Week of .*4/)
  })
})
