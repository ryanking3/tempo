import { describe, expect, it } from 'vitest'
import { assignColumns, clampStart, nextFreeSlot, snap } from '../layout'

const span = (id: string, start_min: number, duration_min: number) => ({ id, start_min, duration_min })

describe('snap / clampStart', () => {
  it.each([
    [7, 0],
    [8, 15],
    [52, 45],
  ])('snap(%i) -> %i', (min, expected) => expect(snap(min)).toBe(expected))

  it.each([
    [-30, 60, 0],
    [1430, 60, 1380],
    [600, 60, 600],
  ])('clampStart(%i, %i) -> %i', (start, dur, expected) => expect(clampStart(start, dur)).toBe(expected))
})

describe('assignColumns', () => {
  it('gives non-overlapping blocks the full width', () => {
    expect(assignColumns([span('a', 540, 60), span('b', 600, 30)])).toEqual({
      a: { col: 0, cols: 1 },
      b: { col: 0, cols: 1 },
    })
  })

  it('puts overlapping blocks side by side', () => {
    expect(assignColumns([span('a', 540, 60), span('b', 570, 60)])).toEqual({
      a: { col: 0, cols: 2 },
      b: { col: 1, cols: 2 },
    })
  })

  it('reuses a freed column within a cluster', () => {
    const out = assignColumns([span('a', 540, 120), span('b', 540, 30), span('c', 600, 30)])
    expect(out).toEqual({ a: { col: 0, cols: 2 }, b: { col: 1, cols: 2 }, c: { col: 1, cols: 2 } })
  })
})

describe('nextFreeSlot', () => {
  it('rounds up to the next 15 minutes', () => {
    expect(nextFreeSlot([], 541, 30)).toBe(555)
  })

  it('skips past back-to-back blocks', () => {
    expect(nextFreeSlot([span('a', 540, 60), span('b', 600, 45)], 540, 30)).toBe(645)
  })

  it('uses a gap that is large enough', () => {
    expect(nextFreeSlot([span('a', 540, 30), span('b', 630, 30)], 540, 60)).toBe(570)
  })

  it('skips a gap that is too small', () => {
    expect(nextFreeSlot([span('a', 540, 30), span('b', 600, 30)], 540, 60)).toBe(630)
  })
})
