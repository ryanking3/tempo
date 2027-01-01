import { beforeEach, describe, expect, it } from 'vitest'
import { addArea, addExam, addHabit, addTask, addTopic, generatePlan, live, toggleCheck, useStore } from '../store'
import { weekSummary } from '../week'

// Monday 2026-12-28 to Sunday 2027-01-03.
const START = '2026-12-28'
const state = () => useStore.getState()
/** Marks a task done at local noon on a date. */
const finish = (id: string, date: string, spent_min = 0) => {
  const [y, m, d] = date.split('-').map(Number)
  state().patch('tasks', id, { done: true, done_at: new Date(y, m - 1, d, 12).toISOString(), spent_min })
}

beforeEach(() => state().reset(null))

describe('weekSummary', () => {
  it('counts what was finished in the week, by area, with focus time', () => {
    const work = addArea('Work')
    finish(addTask({ title: 'A', area_id: work.id }).id, '2026-12-28', 50)
    finish(addTask({ title: 'B', area_id: work.id }).id, '2027-01-03')
    finish(addTask({ title: 'C' }).id, '2026-12-30', 10)
    // Outside the week, and a subtask: neither counts.
    finish(addTask({ title: 'Old' }).id, '2026-12-27', 99)
    finish(addTask({ title: 'Sub', parent_id: 'x' }).id, '2026-12-29')

    const w = weekSummary(state().data, START)
    expect(w.done).toBe(3)
    expect(w.focusMin).toBe(60)
    expect(w.areas).toEqual([
      { id: work.id, name: 'Work', color: work.color, done: 2, focusMin: 50 },
      { id: null, name: 'No area', color: null, done: 1, focusMin: 10 },
    ])
  })

  it('lists what is still open in the week, in date order', () => {
    addTask({ title: 'Late', scheduled_date: '2027-01-02' })
    addTask({ title: 'Early', scheduled_date: '2026-12-29' })
    addTask({ title: 'Next week', scheduled_date: '2027-01-04' })
    addTask({ title: 'No day' })
    expect(weekSummary(state().data, START).open.map((t) => t.title)).toEqual(['Early', 'Late'])
  })

  it('counts each habit against its weekly target, leaving routine steps out', () => {
    const gym = addHabit('Gym', null, 3)
    addHabit('Step', 'routine-1')
    for (const d of ['2026-12-28', '2026-12-30', '2026-12-27']) toggleCheck(gym.id, d)
    expect(weekSummary(state().data, START).habits).toEqual([{ id: gym.id, name: 'Gym', count: 2, target: 3 }])
  })

  it('adds up study sessions by topic, using focus time when there is some', () => {
    const e = addExam('Cardiology', '2027-01-04')
    addTopic(e.id, 'Arrhythmias')
    state().patch('exams', e.id, { availability: [60, 60, 0, 0, 0, 0, 0] })
    generatePlan(e.id, START)
    const [mon, tue] = live(state().data.tasks).sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!))
    finish(mon.id, '2026-12-28', 45)
    finish(tue.id, '2026-12-29')
    expect(weekSummary(state().data, START).study).toMatchObject([
      { exam: 'Cardiology', topic: 'Arrhythmias', sessions: 2, minutes: 105 },
    ])
  })

  it('adds the topics up for each exam, most time first', () => {
    const cardio = addExam('Cardiology', '2027-01-04')
    addTopic(cardio.id, 'Arrhythmias')
    addTopic(cardio.id, 'Heart failure')
    state().patch('exams', cardio.id, { availability: [120, 0, 0, 0, 0, 0, 0] })
    generatePlan(cardio.id, START)
    const renal = addExam('Renal', '2027-01-04')
    addTopic(renal.id, 'AKI')
    state().patch('exams', renal.id, { availability: [0, 60, 0, 0, 0, 0, 0] })
    generatePlan(renal.id, START)
    for (const t of live(state().data.tasks)) finish(t.id, t.scheduled_date!, t.scheduled_date === '2026-12-29' ? 90 : 0)

    const w = weekSummary(state().data, START)
    const total = (name: string) => w.study.filter((s) => s.exam === name).reduce((sum, s) => sum + s.minutes, 0)
    expect(w.exams.map((e) => e.name)).toEqual(['Cardiology', 'Renal'])
    expect(w.exams[0]).toMatchObject({ id: cardio.id, minutes: total('Cardiology') })
    expect(w.exams[1]).toMatchObject({ id: renal.id, sessions: 1, minutes: 90 })
    expect(w.exams[0].minutes).toBeGreaterThan(90)
  })
})
