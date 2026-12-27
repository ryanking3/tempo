import { describe, expect, it } from 'vitest'
import { nextDate, nextDateAfter } from '../recurrence'

describe('nextDate', () => {
  it.each([
    ['2026-12-31', 'daily', '2027-01-01'],
    ['2026-12-28', 'weekly', '2027-01-04'],
    // Friday -> Monday, Saturday -> Monday, Wednesday -> Thursday.
    ['2027-01-01', 'weekdays', '2027-01-04'],
    ['2027-01-02', 'weekdays', '2027-01-04'],
    ['2026-12-30', 'weekdays', '2026-12-31'],
    ['2027-01-15', 'monthly', '2027-02-15'],
    // Clamped to the last day of a shorter month.
    ['2027-01-31', 'monthly', '2027-02-28'],
    ['2026-12-31', 'monthly', '2027-01-31'],
  ] as const)('%s %s -> %s', (from, rule, expected) => {
    expect(nextDate(from, rule)).toBe(expected)
  })
})

describe('nextDateAfter', () => {
  it('skips occurrences already in the past', () => {
    expect(nextDateAfter('2026-12-01', 'weekly', '2026-12-27')).toBe('2026-12-29')
  })

  it('never returns today', () => {
    expect(nextDateAfter('2026-12-26', 'daily', '2026-12-27')).toBe('2026-12-28')
  })
})
