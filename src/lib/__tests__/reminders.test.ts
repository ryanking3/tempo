import { describe, expect, it } from 'vitest'
import { dueReminders } from '../reminders'
import type { Block, Task } from '../types'

const DATE = '2026-12-28'
const block = (id: string, start_min: number, extra: Partial<Block> = {}): Block => ({
  id,
  date: DATE,
  start_min,
  duration_min: 30,
  task_id: null,
  habit_id: null,
  label: 'Lunch',
  deleted: false,
  updated_at: '',
  ...extra,
})
const task = (id: string, extra: Partial<Task> = {}) => ({ id, title: 'Write report', done: false, deleted: false, ...extra }) as Task

const due = (nowMin: number, blocks: Block[], extra: Partial<Parameters<typeof dueReminders>[0]> = {}) =>
  dueReminders({
    blocks,
    tasks: {},
    date: DATE,
    nowMin,
    leadMin: 5,
    morningMin: 480,
    eveningMin: 1080,
    fired: new Set(),
    ...extra,
  })

describe('dueReminders: blocks', () => {
  it.each([
    ['before the lead window', 594, 0],
    ['at the start of the lead window', 595, 1],
    ['at the start time', 600, 1],
    ['after it has started', 601, 0],
  ])('%s', (_name, now, count) => {
    expect(due(now, [block('b', 600)])).toHaveLength(count)
  })

  it('describes the block', () => {
    expect(due(597, [block('b', 600)])).toEqual([
      { key: `${DATE}:block:b:600`, title: 'Lunch', body: 'Starts at 10:00 (in 3 min)' },
    ])
    expect(due(600, [block('b', 600)])[0].body).toBe('Starting now')
  })

  it('uses the habit name, and skips a habit that is gone', () => {
    const b = block('b', 600, { habit_id: 'h', label: '' })
    const habit = { id: 'h', name: 'Gym', deleted: false } as never
    expect(due(598, [b], { habits: { h: habit } })[0].title).toBe('Gym')
    expect(due(598, [b], { habits: {} })).toEqual([])
  })

  it('uses the task title, and skips finished or deleted tasks', () => {
    const b = block('b', 600, { task_id: 't', label: '' })
    expect(due(598, [b], { tasks: { t: task('t') } })[0].title).toBe('Write report')
    expect(due(598, [b], { tasks: { t: task('t', { done: true }) } })).toEqual([])
    expect(due(598, [b], { tasks: { t: task('t', { deleted: true }) } })).toEqual([])
    expect(due(598, [b])).toEqual([])
  })

  it('skips other days, deleted blocks and ones already fired', () => {
    expect(due(598, [block('b', 600, { date: '2026-12-29' })])).toEqual([])
    expect(due(598, [block('b', 600, { deleted: true })])).toEqual([])
    expect(due(598, [block('b', 600)], { fired: new Set([`${DATE}:block:b:600`]) })).toEqual([])
  })

  it('reminds again when a block is moved to a new time', () => {
    const fired = new Set([`${DATE}:block:b:600`])
    expect(due(718, [block('b', 720)], { fired })).toHaveLength(1)
  })
})

describe('dueReminders: daily nudges', () => {
  it.each([
    ['before the morning time', 479, []],
    ['at the morning time', 480, ['Plan your day']],
    ['within half an hour after', 509, ['Plan your day']],
    ['too late for the morning nudge', 510, []],
    ['at the evening time', 1080, ['Review your day']],
  ])('%s', (_name, now, titles) => {
    expect(due(now, []).map((r) => r.title)).toEqual(titles)
  })

  it('fires each nudge once a day', () => {
    expect(due(485, [], { fired: new Set([`${DATE}:morning`]) })).toEqual([])
  })
})
