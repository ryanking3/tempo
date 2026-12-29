import { beforeEach, describe, expect, it } from 'vitest'
import { clock, elapsedMin, endsAt, nextPhase, remainingMs, timerName, timerNote, useFocus, type Session } from '../focus'
import { addTask, useStore } from '../store'

const MIN = 60_000
const T0 = 1_000_000
const session: Session = {
  id: 's',
  taskId: 't',
  label: '',
  kind: 'focus',
  startedAt: T0,
  durationMin: 25,
  pausedAt: null,
  focusMin: 25,
  breakMin: 0,
  repeat: false,
  round: 1,
  blockId: null,
  blockFrom: T0,
  blockOwn: false,
}

beforeEach(() => {
  useStore.getState().reset(null)
  useFocus.setState({ session: null, done: null })
})

describe('elapsedMin / remainingMs', () => {
  it.each([
    [0, 0],
    [59_000, 0],
    [10 * MIN, 10],
    [25 * MIN, 25],
    [90 * MIN, 25],
  ])('%i ms in -> %i min logged', (offset, expected) => {
    expect(elapsedMin(session, T0 + offset)).toBe(expected)
  })

  it('counts down to zero at the session length', () => {
    expect(remainingMs(session, T0)).toBe(25 * MIN)
    expect(remainingMs(session, T0 + 25 * MIN)).toBe(0)
  })

  it('stands still while paused', () => {
    const paused = { ...session, pausedAt: T0 + 10 * MIN }
    expect(remainingMs(paused, T0 + 20 * MIN)).toBe(15 * MIN)
    expect(elapsedMin(paused, T0 + 20 * MIN)).toBe(10)
    expect(endsAt(paused)).toBeNull()
    expect(endsAt(session)).toBe(T0 + 25 * MIN)
  })
})

describe('clock', () => {
  it.each([
    [25 * MIN, '25:00'],
    [59_001, '01:00'],
    [1, '00:01'],
    [0, '00:00'],
    [-5000, '00:00'],
    [90 * MIN, '1:30:00'],
  ])('%i ms -> %s', (ms, text) => {
    expect(clock(ms)).toBe(text)
  })
})

describe('timerName', () => {
  const tasks = { t: { title: 'Deep work' } }
  it.each([
    [session, 'Deep work'],
    [{ ...session, taskId: null, label: ' Cardiology ' }, 'Cardiology'],
    [{ ...session, taskId: null }, 'Timer'],
    [{ ...session, taskId: 'gone', label: 'Notes' }, 'Notes'],
    [{ ...session, kind: 'break' as const }, 'Break'],
  ])('names a timer by task, then label, then kind', (s, name) => {
    expect(timerName(s, tasks)).toBe(name)
  })
})

describe('nextPhase', () => {
  it('has nothing after a focus round with no break', () => {
    expect(nextPhase(session)).toBeNull()
  })

  it('goes from focus to break to the next round, keeping the task and lengths', () => {
    const rest = nextPhase({ ...session, breakMin: 5, durationMin: 30 })
    expect(rest).toMatchObject({ kind: 'break', durationMin: 5, taskId: 't', round: 1, focusMin: 25 })
    const round2 = nextPhase({ ...session, kind: 'break', durationMin: 5, breakMin: 5 })
    expect(round2).toMatchObject({ kind: 'focus', durationMin: 25, taskId: 't', round: 2, breakMin: 5 })
  })
})

describe('useFocus', () => {
  const spent = (id: string) => useStore.getState().data.tasks[id].spent_min
  const focus = () => useFocus.getState()

  it('logs whole minutes worked when stopped early', () => {
    const t = addTask({ title: 'Deep work' })
    focus().start({ taskId: t.id, durationMin: 25 }, T0)
    focus().stop(T0 + 10.5 * MIN)
    expect(spent(t.id)).toBe(10)
    expect(focus().session).toBeNull()
    expect(focus().done).toBeNull()
  })

  it('logs the full length when the timer runs out, adds to earlier time, and reports it', () => {
    const t = addTask({ title: 'Deep work', spent_min: 5 })
    focus().start({ taskId: t.id, durationMin: 25 }, T0)
    focus().finish(T0 + 25 * MIN + 500)
    expect(spent(t.id)).toBe(30)
    expect(focus().session).toBeNull()
    expect(focus().done).toMatchObject({ at: T0 + 25 * MIN, missed: false, auto: false })
  })

  it('does not finish a timer that still has time left', () => {
    focus().start({ durationMin: 25 }, T0)
    focus().finish(T0 + 24 * MIN)
    expect(focus().session).not.toBeNull()
    expect(focus().done).toBeNull()
  })

  it('reports a timer that ran out while the app was closed as missed', () => {
    focus().start({ durationMin: 25 }, T0)
    focus().finish(T0 + 40 * MIN)
    expect(focus().done).toMatchObject({ missed: true, at: T0 + 25 * MIN })
  })

  it('starting a new timer ends and logs the running one', () => {
    const a = addTask({ title: 'A' })
    const b = addTask({ title: 'B' })
    focus().start({ taskId: a.id, durationMin: 25 }, T0)
    focus().start({ taskId: b.id, durationMin: 25 }, T0 + 7 * MIN)
    expect(spent(a.id)).toBe(7)
    expect(focus().session?.taskId).toBe(b.id)
  })

  it('leaves paused time out of what is logged, and pushes the end back', () => {
    const t = addTask({ title: 'Deep work' })
    focus().start({ taskId: t.id, durationMin: 25 }, T0)
    focus().pause(T0 + 10 * MIN)
    focus().resume(T0 + 30 * MIN)
    expect(endsAt(focus().session!)).toBe(T0 + 45 * MIN)
    focus().stop(T0 + 33 * MIN)
    expect(spent(t.id)).toBe(13)
  })

  it('adds minutes to a running timer, up to the longest timer allowed', () => {
    focus().start({ durationMin: 25 }, T0)
    focus().extend(5, T0 + 10 * MIN)
    expect(focus().session?.durationMin).toBe(30)
    focus().extend(600, T0 + 10 * MIN)
    expect(remainingMs(focus().session!, T0 + 10 * MIN)).toBe(180 * MIN)
  })

  it('logs nothing for a break or a timer with no task', () => {
    const t = addTask({ title: 'Deep work' })
    focus().start({ taskId: t.id, kind: 'break', durationMin: 5 }, T0)
    focus().finish(T0 + 5 * MIN)
    focus().start({ durationMin: 5 }, T0)
    focus().finish(T0 + 5 * MIN)
    expect(spent(t.id)).toBe(0)
  })

  it('offers the break, then the next round, from a finished timer', () => {
    focus().start({ durationMin: 25, breakMin: 5, label: 'Cardiology' }, T0)
    focus().finish(T0 + 25 * MIN)
    expect(focus().session).toBeNull()
    focus().next(T0 + 26 * MIN)
    expect(focus().session).toMatchObject({ kind: 'break', durationMin: 5, startedAt: T0 + 26 * MIN })
    expect(focus().done).toBeNull()
    focus().finish(T0 + 31 * MIN)
    focus().next(T0 + 31 * MIN)
    expect(focus().session).toMatchObject({ kind: 'focus', durationMin: 25, round: 2, label: 'Cardiology' })
  })

  it('runs a few more minutes of the same from a finished timer', () => {
    const t = addTask({ title: 'Deep work' })
    focus().start({ taskId: t.id, durationMin: 25, breakMin: 5 }, T0)
    focus().finish(T0 + 25 * MIN)
    focus().again(5, T0 + 25 * MIN)
    expect(focus().session).toMatchObject({ taskId: t.id, durationMin: 5, breakMin: 5, focusMin: 25 })
  })

  it('with repeat on, starts the break by itself from the moment the round ended', () => {
    focus().start({ durationMin: 25, breakMin: 5, repeat: true }, T0)
    focus().finish(T0 + 25 * MIN + 2000)
    expect(focus().session).toMatchObject({ kind: 'break', startedAt: T0 + 25 * MIN })
    expect(focus().done).toMatchObject({ auto: true, missed: false })
  })

  it('with repeat on, stops instead of carrying on when the round ended while the app was closed', () => {
    focus().start({ durationMin: 25, breakMin: 5, repeat: true }, T0)
    focus().finish(T0 + 60 * MIN)
    expect(focus().session).toBeNull()
    expect(focus().done).toMatchObject({ auto: false, missed: true })
  })
})

describe('timerNote', () => {
  it.each([
    [session, 'Deep work', 'Time’s up', '25 min · Deep work'],
    [session, 'Timer', 'Time’s up', '25 min'],
    [{ ...session, kind: 'break' as const }, 'Break', 'Break over', 'Back to it.'],
  ])('words a finished timer', (s, name, title, body) => {
    expect(timerNote(s, name)).toEqual({ title, body, tag: 'timer:s' })
  })
})
