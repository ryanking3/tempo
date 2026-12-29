import { beforeEach, describe, expect, it } from 'vitest'
import { parseCapture } from '../parse'
import {
  addArea,
  addBlock,
  addHabit,
  addRoutine,
  addTask,
  blockHabit,
  blockTask,
  capture,
  deleteArea,
  deleteHabit,
  deleteRoutine,
  deleteTask,
  dirtyKey,
  live,
  logFocus,
  moveTaskToDay,
  reorderTask,
  setCount,
  toggleCheck,
  toggleTask,
  useStore,
} from '../store'

const TODAY = '2026-12-27'
const state = () => useStore.getState()
const tasks = () => live(state().data.tasks)
const blocks = () => live(state().data.blocks)

beforeEach(() => state().reset(null))

describe('put / remove', () => {
  it('marks a changed row dirty once and soft-deletes', () => {
    const t = addTask({ title: 'A' })
    state().patch('tasks', t.id, { title: 'B' })
    expect(state().dirty).toEqual([dirtyKey('tasks', t.id)])
    state().remove('tasks', t.id)
    expect(state().data.tasks[t.id]).toMatchObject({ title: 'B', deleted: true })
    expect(tasks()).toEqual([])
  })
})

describe('capture', () => {
  it('creates a task and a time block when a time is given', () => {
    const task = capture(parseCapture('Standup at 9:30 15m', [], TODAY))!
    expect(task).toMatchObject({ title: 'Standup', scheduled_date: TODAY, estimate_min: 15 })
    expect(blocks()).toMatchObject([{ task_id: task.id, date: TODAY, start_min: 570, duration_min: 15 }])
  })

  it('uses the fallback day and area only when the text gives none', () => {
    const area = addArea('Work')
    const other = addArea('Personal')
    const fallback = { area_id: area.id, scheduled_date: TODAY }
    expect(capture(parseCapture('Plain', [area, other], TODAY), fallback)).toMatchObject({
      area_id: area.id,
      scheduled_date: TODAY,
    })
    expect(capture(parseCapture('Dated tomorrow #personal', [area, other], TODAY), fallback)).toMatchObject({
      area_id: other.id,
      scheduled_date: '2026-12-28',
    })
  })

  it('ignores a line with no title', () => {
    expect(capture(parseCapture('tomorrow p1', [], TODAY))).toBeNull()
    expect(tasks()).toEqual([])
  })
})

describe('toggleTask', () => {
  it('completes and reopens a plain task', () => {
    const t = addTask({ title: 'A' })
    toggleTask(t.id, TODAY)
    expect(state().data.tasks[t.id]).toMatchObject({ done: true })
    expect(state().data.tasks[t.id].done_at).not.toBeNull()
    toggleTask(t.id, TODAY)
    expect(state().data.tasks[t.id]).toMatchObject({ done: false, done_at: null })
    expect(tasks()).toHaveLength(1)
  })

  it('creates the next occurrence of a recurring task, once', () => {
    const t = addTask({ title: 'Stretch', recurrence: 'daily', scheduled_date: '2026-12-25', priority: 2 })
    toggleTask(t.id, TODAY)
    const next = tasks().filter((x) => x.id !== t.id)
    expect(next).toMatchObject([
      { title: 'Stretch', recurrence: 'daily', scheduled_date: '2026-12-28', done: false, priority: 2 },
    ])
    // Reopening and completing the original again must not spawn another copy.
    toggleTask(t.id, TODAY)
    toggleTask(t.id, TODAY)
    expect(tasks()).toHaveLength(2)
  })

  it('advances the due date when the task repeats by due date', () => {
    const t = addTask({ title: 'Rent', recurrence: 'monthly', due_date: '2026-12-31' })
    toggleTask(t.id, TODAY)
    expect(tasks().find((x) => x.id !== t.id)).toMatchObject({ due_date: '2027-01-31', scheduled_date: null })
  })
})

describe('deleting', () => {
  it('removes a task with its subtasks and blocks', () => {
    const t = addTask({ title: 'Parent' })
    addTask({ title: 'Child', parent_id: t.id })
    addBlock({ date: TODAY, start_min: 600, duration_min: 30, task_id: t.id, label: '' })
    const keep = addBlock({ date: TODAY, start_min: 700, duration_min: 30, task_id: null, label: 'Lunch' })
    deleteTask(t.id)
    expect(tasks()).toEqual([])
    expect(blocks().map((b) => b.id)).toEqual([keep.id])
  })

  it('moves an area\'s tasks to the inbox and clears the filter', () => {
    const area = addArea('Work')
    const t = addTask({ title: 'A', area_id: area.id })
    state().setSettings({ areaFilter: area.id })
    deleteArea(area.id)
    expect(state().data.tasks[t.id]).toMatchObject({ area_id: null, deleted: false })
    expect(state().settings.areaFilter).toBeNull()
  })
})

describe('blockTask', () => {
  it('places tasks one after another on a future day, from 09:00', () => {
    const a = addTask({ title: 'A', estimate_min: 60 })
    const b = addTask({ title: 'B' })
    blockTask(a.id, '2027-01-04')
    blockTask(b.id, '2027-01-04')
    expect(blocks().map((x) => [x.start_min, x.duration_min])).toEqual([
      [540, 60],
      [600, 30],
    ])
    expect(state().data.tasks[a.id].scheduled_date).toBe('2027-01-04')
  })

  it('moves the existing block instead of adding a second one', () => {
    const a = addTask({ title: 'A' })
    blockTask(a.id, '2027-01-04')
    blockTask(a.id, '2027-01-04', 780)
    expect(blocks()).toMatchObject([{ task_id: a.id, start_min: 780 }])
  })
})

describe('reorderTask', () => {
  const order = () =>
    tasks()
      .sort((a, b) => a.sort - b.sort)
      .map((t) => t.title)
  const make = () => ['A', 'B', 'C'].map((title, i) => addTask({ title, sort: (i + 1) * 100 }))

  it.each([
    ['C before A', 2, 0, false, ['C', 'A', 'B']],
    ['A after C', 0, 2, true, ['B', 'C', 'A']],
    ['A after B', 0, 1, true, ['B', 'A', 'C']],
    ['C before B', 2, 1, false, ['A', 'C', 'B']],
    ['B onto itself', 1, 1, true, ['A', 'B', 'C']],
  ])('%s', (_name, from, to, after, expected) => {
    const list = make()
    reorderTask(list[from].id, list[to].id, after, list)
    expect(order()).toEqual(expected)
  })
})

describe('habits and routines', () => {
  const checks = () => live(state().data.checks)

  it('ticks and unticks a habit for a day', () => {
    const h = addHabit('Run')
    toggleCheck(h.id, TODAY)
    expect(checks()).toMatchObject([{ habit_id: h.id, date: TODAY }])
    toggleCheck(h.id, TODAY)
    expect(checks()).toEqual([])
  })

  it('unticking clears duplicate rows left by two devices', () => {
    const h = addHabit('Run')
    toggleCheck(h.id, TODAY)
    state().put('checks', { ...checks()[0], id: 'dup' })
    expect(checks()).toHaveLength(2)
    toggleCheck(h.id, TODAY)
    expect(checks()).toEqual([])
  })

  it('deleting a routine removes its steps and their ticks, not other habits', () => {
    const routine = addRoutine('Morning')
    const step = addHabit('Stretch', routine.id)
    const other = addHabit('Read')
    toggleCheck(step.id, TODAY)
    toggleCheck(other.id, TODAY)
    deleteRoutine(routine.id)
    expect(live(state().data.routines)).toEqual([])
    expect(live(state().data.habits).map((h) => h.id)).toEqual([other.id])
    expect(checks().map((c) => c.habit_id)).toEqual([other.id])
  })
})

describe('logFocus', () => {
  it('adds minutes to the task and ignores zero', () => {
    const t = addTask({ title: 'A' })
    logFocus(t.id, 25)
    logFocus(t.id, 0)
    logFocus(t.id, 10)
    expect(state().data.tasks[t.id].spent_min).toBe(35)
  })
})

describe('moveTaskToDay', () => {
  it('moves the task and its block for that day, keeping the time', () => {
    const t = addTask({ title: 'A', scheduled_date: '2026-12-28' })
    addBlock({ date: '2026-12-28', start_min: 600, duration_min: 60, task_id: t.id, label: '' })
    const other = addBlock({ date: '2026-12-28', start_min: 720, duration_min: 30, task_id: null, label: 'Lunch' })
    moveTaskToDay(t.id, '2026-12-30')
    expect(state().data.tasks[t.id].scheduled_date).toBe('2026-12-30')
    expect(blocks().find((b) => b.task_id === t.id)).toMatchObject({ date: '2026-12-30', start_min: 600 })
    expect(state().data.blocks[other.id].date).toBe('2026-12-28')
  })

  it('schedules a task that had no day', () => {
    const t = addTask({ title: 'A' })
    moveTaskToDay(t.id, '2026-12-30')
    expect(state().data.tasks[t.id].scheduled_date).toBe('2026-12-30')
  })

  it('does nothing when the task is already on that day', () => {
    const t = addTask({ title: 'A', scheduled_date: '2026-12-28' })
    useStore.setState({ dirty: [] })
    moveTaskToDay(t.id, '2026-12-28')
    expect(state().dirty).toEqual([])
  })
})

describe('habits on the timeline', () => {
  it('gives a habit a block of its own length, and moves it rather than adding a second', () => {
    const gym = addHabit('Gym', null, 3)
    state().patch('habits', gym.id, { duration_min: 60 })
    const b = blockHabit(gym.id, TODAY, 19 * 60)!
    expect(b).toMatchObject({ date: TODAY, start_min: 1140, duration_min: 60, habit_id: gym.id, task_id: null })
    expect(blockHabit(gym.id, TODAY, 18 * 60)!.id).toBe(b.id)
    expect(blocks()).toHaveLength(1)
    expect(blocks()[0].start_min).toBe(1080)
    // Another day gets its own block.
    blockHabit(gym.id, '2026-12-29', 7 * 60)
    expect(blocks()).toHaveLength(2)
  })

  it('uses half an hour for a habit with no length, in a free slot', () => {
    const h = addHabit('Read')
    addBlock({ date: '2026-12-30', start_min: 9 * 60, duration_min: 60, task_id: null, label: 'Busy' })
    expect(blockHabit(h.id, '2026-12-30')).toMatchObject({ start_min: 600, duration_min: 30 })
  })

  it('deleting a habit removes its blocks', () => {
    const h = addHabit('Read')
    blockHabit(h.id, TODAY, 600)
    deleteHabit(h.id)
    expect(blocks()).toEqual([])
    expect(blockHabit(h.id, TODAY)).toBeNull()
  })
})

describe('setCount', () => {
  const checks = () => live(state().data.checks)

  it('logs, changes and clears the number for a day', () => {
    const h = addHabit('Questions')
    state().patch('habits', h.id, { target_count: 40 })
    setCount(h.id, TODAY, 12)
    setCount(h.id, TODAY, 30)
    expect(checks()).toHaveLength(1)
    expect(checks()[0]).toMatchObject({ habit_id: h.id, date: TODAY, count: 30 })
    setCount(h.id, TODAY, 0)
    expect(checks()).toEqual([])
  })

  it('ticking a habit with a number logs the whole number', () => {
    const h = addHabit('Questions')
    state().patch('habits', h.id, { target_count: 40 })
    toggleCheck(h.id, TODAY)
    expect(checks()[0].count).toBe(40)
    toggleCheck(h.id, TODAY)
    expect(checks()).toEqual([])
  })
})
