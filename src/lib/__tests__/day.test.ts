import { describe, expect, it } from 'vitest'
import { splitByTime, type Slot } from '../day'

const ids = (list: { id: string }[]) => list.map((t) => t.id)

describe('splitByTime', () => {
  it('puts tasks with a time block first in time order and leaves the rest as given', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
    const slots = new Map<string, Slot>([
      ['a', { start: 1200, end: 1230 }],
      ['c', { start: 840, end: 960 }],
      ['e', { start: 840, end: 870 }],
    ])
    const { timed, untimed } = splitByTime(tasks, slots)
    // Same start: the shorter one first.
    expect(ids(timed)).toEqual(['e', 'c', 'a'])
    expect(ids(untimed)).toEqual(['b', 'd'])
  })

  it('handles a day with no blocks', () => {
    expect(splitByTime([{ id: 'a' }], new Map())).toEqual({ timed: [], untimed: [{ id: 'a' }] })
  })
})
