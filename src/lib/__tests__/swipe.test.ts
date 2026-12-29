import { describe, expect, it } from 'vitest'
import { swipeAction, swipeAxis, SWIPE_COMMIT } from '../swipe'

describe('swipeAxis', () => {
  it.each([
    [4, 3, null],
    [30, 5, 'x'],
    [-30, 5, 'x'],
    [5, 30, 'y'],
    // A diagonal is a scroll, so a list never swipes by accident.
    [20, 18, 'y'],
  ])('dx %i, dy %i → %s', (dx, dy, want) => {
    expect(swipeAxis(dx, dy)).toBe(want)
  })
})

describe('swipeAction', () => {
  it.each([
    [SWIPE_COMMIT, false, 'complete'],
    [SWIPE_COMMIT - 1, false, null],
    [-SWIPE_COMMIT, false, 'tomorrow'],
    [-SWIPE_COMMIT, true, null],
    [SWIPE_COMMIT, true, 'complete'],
    [0, false, null],
  ])('dx %i, done %s → %s', (dx, done, want) => {
    expect(swipeAction(dx, done)).toBe(want)
  })
})
