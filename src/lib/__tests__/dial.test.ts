import { describe, expect, it } from 'vitest'
import { angleOf, laps, lengthText, pressAt, quickLengths, remember, rememberLabel, snap, snapPress, turn } from '../dial'

describe('angleOf', () => {
  it.each([
    [100, 0, 0],
    [200, 100, 90],
    [100, 200, 180],
    [0, 100, 270],
  ])('point (%i, %i) around (100, 100) is at %i degrees', (x, y, deg) => {
    expect(angleOf(x, y, 100, 100)).toBeCloseTo(deg)
  })
})

describe('turn', () => {
  it.each([
    [25, 150, 180, 30],
    [25, 150, 120, 20],
    // Across twelve o'clock: forward adds to the hour, back takes from it.
    [58, 348, 6, 61],
    [61, 6, 348, 58],
    // Clamped at both ends.
    [2, 12, 330, 0],
    [178, 348, 60, 180],
  ])('%i min turned from %i to %i degrees is %i min', (minutes, from, to, expected) => {
    expect(turn(minutes, from, to, 180)).toBeCloseTo(expected)
  })
})

describe('pressAt', () => {
  it.each([
    [25, 270, 45],
    [58, 6, 61],
    [61, 348, 58],
    [120, 90, 135],
    [60, 354, 59],
    // Nothing above the longest timer.
    [178, 30, 125],
  ])('pressing a dial on %i min at %i degrees gives %i min', (current, deg, expected) => {
    expect(pressAt(current, deg, 180)).toBeCloseTo(expected)
  })
})

describe('snap', () => {
  it.each([
    [0, 1],
    [0.4, 1],
    [3.4, 3],
    [4.6, 5],
    [22.4, 22],
    [22.6, 23],
    [179.2, 179],
    [500, 180],
  ])('a turn to %f settles on %i', (raw, expected) => {
    expect(snap(raw, 180)).toBe(expected)
  })

  it.each([
    [0, 1],
    [3.4, 3],
    [4.6, 5],
    [22.4, 20],
    [22.6, 25],
    [179, 180],
    [500, 180],
  ])('a press at %f settles on %i', (raw, expected) => {
    expect(snapPress(raw, 180)).toBe(expected)
  })
})

describe('laps', () => {
  it.each([
    [0, 0, 0],
    [15, 0, 0.25],
    [60, 0, 1],
    [75, 1, 0.25],
    [120, 1, 1],
    [180, 2, 1],
  ])('%i min is %i full hours and %f of the ring', (minutes, full, part) => {
    expect(laps(minutes)).toEqual({ full, part })
  })
})

describe('lengthText', () => {
  it.each([
    [25, '25 min'],
    [60, '1 h'],
    [75, '1 h 15 min'],
  ])('%i -> %s', (minutes, text) => {
    expect(lengthText(minutes)).toBe(text)
  })
})

describe('recent lengths', () => {
  it('keeps the last three of the user\'s own lengths, newest first', () => {
    let recent: number[] = []
    for (const m of [20, 35, 50, 40]) recent = remember(recent, m)
    expect(recent).toEqual([40, 50, 35])
  })

  it('moves a length used again to the front instead of keeping it twice', () => {
    expect(remember([40, 50, 35], 35)).toEqual([35, 40, 50])
  })

  it('does not keep a length that has a button already', () => {
    expect(remember([40], 25)).toEqual([40])
  })

  it('offers them among the fixed buttons, shortest first', () => {
    expect(quickLengths([])).toEqual([5, 15, 25, 45, 60, 90])
    expect(quickLengths([40, 50, 35])).toEqual([5, 15, 25, 35, 40, 45, 50, 60, 90])
    // More than three saved by an older version: only the newest three show.
    expect(quickLengths([40, 50, 35, 12])).not.toContain(12)
  })
})

describe('recent timer names', () => {
  it('keeps the last five, newest first', () => {
    let recent: string[] = []
    for (const l of ['a', 'b', 'c', 'd', 'e', 'f']) recent = rememberLabel(recent, l)
    expect(recent).toEqual(['f', 'e', 'd', 'c', 'b'])
  })

  it('counts a name once whatever its capitals or spaces, keeping the newest spelling', () => {
    expect(rememberLabel(['Study cardio', 'Anki'], '  study Cardio ')).toEqual(['study Cardio', 'Anki'])
  })

  it('ignores a timer with no name', () => {
    expect(rememberLabel(['Anki'], '   ')).toEqual(['Anki'])
  })
})
