import { beforeEach, describe, expect, it } from 'vitest'
import { stopTimer, useFocus } from '../focus'
import { useToast } from '../undo'
import { addBlock, addTask, live, useStore } from '../store'

const MIN = 60_000
/** 10:00 local on a fixed day. */
const T0 = new Date(2026, 11, 28, 10, 0).getTime()
const blocks = () => live(useStore.getState().data.blocks).sort((a, b) => a.start_min - b.start_min)
const spans = () => blocks().map((b) => [b.start_min, b.duration_min, b.label])
const focus = () => useFocus.getState()

beforeEach(() => {
  useStore.getState().reset(null)
  useStore.getState().setSettings({ timerBlocks: true })
  useFocus.setState({ session: null, done: null })
  useToast.setState({ toast: null })
})

describe('a timer on the calendar', () => {
  it('appears when it starts, named after the timer', () => {
    focus().start({ durationMin: 15, label: 'Study cardio' }, T0)
    expect(blocks()).toMatchObject([{ date: '2026-12-28', start_min: 600, duration_min: 15, label: 'Study cardio', task_id: null }])
    expect(focus().session?.blockId).toBe(blocks()[0].id)
  })

  it('is called Timer without a name, and links to its task with one', () => {
    focus().start({ durationMin: 15 }, T0)
    expect(blocks()[0].label).toBe('Timer')
    const task = addTask({ title: 'Essay' })
    focus().start({ durationMin: 20, taskId: task.id }, T0 + 5 * MIN)
    expect(blocks()[1]).toMatchObject({ task_id: task.id, label: '', start_min: 605, duration_min: 20 })
  })

  it('grows with more time and shrinks when stopped early', () => {
    focus().start({ durationMin: 15, label: 'a' }, T0)
    focus().extend(5, T0 + MIN)
    expect(spans()).toEqual([[600, 20, 'a']])
    focus().stop(T0 + 8 * MIN)
    expect(spans()).toEqual([[600, 8, 'a']])
  })

  it('goes when the timer ran under two minutes', () => {
    focus().start({ durationMin: 15 }, T0)
    focus().stop(T0 + 90_000)
    expect(blocks()).toEqual([])
  })

  it('stretches over a short pause', () => {
    focus().start({ durationMin: 15, label: 'a' }, T0)
    focus().pause(T0 + 5 * MIN)
    focus().resume(T0 + 8 * MIN)
    expect(spans()).toEqual([[600, 18, 'a']])
    focus().finish(T0 + 18 * MIN)
    expect(spans()).toEqual([[600, 18, 'a']])
  })

  it('splits at a pause of more than ten minutes', () => {
    focus().start({ durationMin: 30, label: 'a' }, T0)
    focus().pause(T0 + 10 * MIN)
    focus().resume(T0 + 40 * MIN)
    expect(spans()).toEqual([
      [600, 10, 'a'],
      [640, 20, 'a'],
    ])
  })

  it('ends where it was paused when stopped during a pause', () => {
    focus().start({ durationMin: 30, label: 'a' }, T0)
    focus().pause(T0 + 10 * MIN)
    focus().stop(T0 + 25 * MIN)
    expect(spans()).toEqual([[600, 10, 'a']])
  })

  it('uses the block the task already has now, and only ever lengthens it', () => {
    const task = addTask({ title: 'Essay' })
    addBlock({ date: '2026-12-28', start_min: 570, duration_min: 60, task_id: task.id, label: '' })
    focus().start({ durationMin: 15, taskId: task.id }, T0)
    expect(spans()).toEqual([[570, 60, '']])
    focus().extend(30, T0 + MIN)
    expect(spans()).toEqual([[570, 75, '']])
    focus().stop(T0 + 2 * MIN)
    expect(spans()).toEqual([[570, 75, '']])
  })

  it('gives each round its own block and leaves breaks as gaps', () => {
    focus().start({ durationMin: 25, label: 'a', breakMin: 5, repeat: true }, T0)
    focus().finish(T0 + 25 * MIN)
    expect(focus().session?.kind).toBe('break')
    focus().finish(T0 + 30 * MIN)
    expect(spans()).toEqual([
      [600, 25, 'a'],
      [630, 25, 'a'],
    ])
  })

  it('lengthens the same block when a finished timer is given a few more minutes', () => {
    focus().start({ durationMin: 15, label: 'a' }, T0)
    focus().finish(T0 + 15 * MIN)
    focus().again(5, T0 + 16 * MIN)
    expect(spans()).toEqual([[600, 21, 'a']])
  })

  it('stops at midnight', () => {
    focus().start({ durationMin: 60, label: 'a' }, new Date(2026, 11, 28, 23, 30).getTime())
    expect(spans()).toEqual([[1410, 30, 'a']])
  })

  it('leaves a block the user deleted alone', () => {
    focus().start({ durationMin: 15 }, T0)
    useStore.getState().remove('blocks', blocks()[0].id)
    focus().extend(5, T0 + MIN)
    focus().stop(T0 + 5 * MIN)
    expect(blocks()).toEqual([])
  })

  it('adds nothing when the setting is off', () => {
    useStore.getState().setSettings({ timerBlocks: false })
    focus().start({ durationMin: 15 }, T0)
    expect(blocks()).toEqual([])
  })
})

describe('stopping early on a planned block', () => {
  const toast = () => useToast.getState().toast
  const planned = (duration_min = 60) => {
    const task = addTask({ title: 'Essay' })
    addBlock({ date: '2026-12-28', start_min: 600, duration_min, task_id: task.id, label: '' })
    return task
  }

  it('offers to end the block where the timer stopped, and can be undone', () => {
    const task = planned()
    focus().start({ durationMin: 45, taskId: task.id }, T0)
    stopTimer(T0 + 25 * MIN)
    expect(spans()).toEqual([[600, 60, '']])
    expect(toast()).toMatchObject({ message: 'Stopped with 35m of the block left', action: { label: 'Trim block' } })

    toast()!.action!.run()
    expect(spans()).toEqual([[600, 25, '']])
    expect(toast()?.message).toBe('Block trimmed to 25m')
    toast()!.undo!()
    expect(spans()).toEqual([[600, 60, '']])
  })

  it('counts from where a paused timer was paused', () => {
    const task = planned()
    focus().start({ durationMin: 45, taskId: task.id }, T0)
    focus().pause(T0 + 20 * MIN)
    stopTimer(T0 + 28 * MIN)
    toast()!.action!.run()
    expect(spans()).toEqual([[600, 20, '']])
  })

  it('never cuts the block under five minutes', () => {
    const task = planned()
    focus().start({ durationMin: 45, taskId: task.id }, T0)
    stopTimer(T0 + MIN)
    toast()!.action!.run()
    expect(spans()).toEqual([[600, 5, '']])
  })

  it('says nothing when little of the block is left', () => {
    const task = planned(30)
    focus().start({ durationMin: 30, taskId: task.id }, T0)
    stopTimer(T0 + 27 * MIN)
    expect(toast()).toBeNull()
    expect(spans()).toEqual([[600, 30, '']])
  })

  it('says nothing for a block the timer made, which shrinks by itself', () => {
    focus().start({ durationMin: 45, label: 'a' }, T0)
    stopTimer(T0 + 10 * MIN)
    expect(toast()).toBeNull()
    expect(spans()).toEqual([[600, 10, 'a']])
  })
})
