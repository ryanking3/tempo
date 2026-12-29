import { describe, expect, it } from 'vitest'
import { dayLoad, splitByTime, type Slot } from '../day'
import type { Block, Task } from '../types'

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

describe('dayLoad', () => {
  const task = (id: string, estimate_min: number | null) => ({ id, estimate_min }) as Task
  const block = (task_id: string | null, duration_min: number, deleted = false) =>
    ({ task_id, duration_min, deleted }) as Block

  it('counts a task at its block length, else its estimate, plus blocks that are not tasks', () => {
    const planned = [task('a', 30), task('b', 60), task('c', null), task('d', null)]
    const blocks = [block('a', 90), block(null, 45), block('d', 15), block(null, 500, true)]
    // a 90 (block beats estimate) + b 60 + d 15 + lunch 45; c cannot be counted.
    expect(dayLoad(planned, blocks)).toEqual({ minutes: 210, unsized: 1 })
  })

  it('is empty for an empty day', () => {
    expect(dayLoad([], [])).toEqual({ minutes: 0, unsized: 0 })
  })
})
