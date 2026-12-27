import { beforeEach, describe, expect, it } from 'vitest'
import { elapsedMin, remainingMs, useFocus } from '../focus'
import { addTask, useStore } from '../store'

const MIN = 60_000
const session = { taskId: 't', startedAt: 1_000_000, durationMin: 25 }

beforeEach(() => {
  useStore.getState().reset(null)
  useFocus.setState({ session: null })
})

describe('elapsedMin / remainingMs', () => {
  it.each([
    [0, 0],
    [59_000, 0],
    [10 * MIN, 10],
    [25 * MIN, 25],
    [90 * MIN, 25],
  ])('%i ms in -> %i min logged', (offset, expected) => {
    expect(elapsedMin(session, session.startedAt + offset)).toBe(expected)
  })

  it('counts down to zero at the session length', () => {
    expect(remainingMs(session, session.startedAt)).toBe(25 * MIN)
    expect(remainingMs(session, session.startedAt + 25 * MIN)).toBe(0)
  })
})

describe('useFocus', () => {
  const spent = (id: string) => useStore.getState().data.tasks[id].spent_min

  it('logs whole minutes worked when stopped early', () => {
    const t = addTask({ title: 'Deep work' })
    useFocus.getState().start(t.id, 25)
    const { startedAt } = useFocus.getState().session!
    useFocus.getState().stop(startedAt + 10.5 * MIN)
    expect(spent(t.id)).toBe(10)
    expect(useFocus.getState().session).toBeNull()
  })

  it('logs the full length when the session runs out, and adds to earlier time', () => {
    const t = addTask({ title: 'Deep work', spent_min: 5 })
    useFocus.getState().start(t.id, 25)
    const { startedAt } = useFocus.getState().session!
    useFocus.getState().stop(startedAt + 40 * MIN)
    expect(spent(t.id)).toBe(30)
  })

  it('starting a new session ends and logs the running one', () => {
    const a = addTask({ title: 'A' })
    const b = addTask({ title: 'B' })
    useFocus.setState({ session: { taskId: a.id, startedAt: Date.now() - 7 * MIN, durationMin: 25 } })
    useFocus.getState().start(b.id, 25)
    expect(spent(a.id)).toBe(7)
    expect(useFocus.getState().session?.taskId).toBe(b.id)
  })
})
