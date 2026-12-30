import { describe, expect, it } from 'vitest'
import { lookAhead } from '../upcoming'
import type { Block, Exam, Task } from '../types'

const TODAY = '2026-12-28' // a Monday
let n = 0
const task = (title: string, fields: Partial<Task> = {}): Task =>
  ({
    id: `t${++n}`,
    title,
    done: false,
    deleted: false,
    scheduled_date: null,
    due_date: null,
    estimate_min: null,
    priority: 0,
    sort: n,
    ...fields,
  }) as Task
const block = (date: string, start_min: number, fields: Partial<Block> = {}): Block =>
  ({ id: `b${++n}`, date, start_min, duration_min: 60, task_id: null, habit_id: null, label: '', deleted: false, ...fields }) as Block
const titles = (list: Task[]) => list.map((t) => t.title)

describe('lookAhead', () => {
  it('lays the next seven days out from tomorrow', () => {
    const { days } = lookAhead([], [], [], TODAY)
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04',
    ])
  })

  it('puts a task on the day it is planned, or its deadline when it has no day', () => {
    const { days } = lookAhead(
      [task('planned', { scheduled_date: '2026-12-29' }), task('deadline', { due_date: '2026-12-30' })],
      [],
      [],
      TODAY,
    )
    expect(titles(days[0].tasks)).toEqual(['planned'])
    expect(titles(days[1].tasks)).toEqual(['deadline'])
  })

  it('shows a task again on the day it is due, without counting its time twice', () => {
    const t = task('essay', { scheduled_date: '2026-12-29', due_date: '2026-12-31', estimate_min: 60 })
    const { days } = lookAhead([t], [], [], TODAY)
    expect(titles(days[0].tasks)).toEqual(['essay'])
    expect(titles(days[2].tasks)).toEqual(['essay'])
    expect(days[0].load.minutes).toBe(60)
    expect(days[2].load.minutes).toBe(0)
  })

  it('orders a day by time, tasks without one last, and lists blocks that are not tasks', () => {
    const late = task('late', { scheduled_date: '2026-12-29' })
    const early = task('early', { scheduled_date: '2026-12-29' })
    const loose = task('loose', { scheduled_date: '2026-12-29' })
    const { days } = lookAhead(
      [loose, late, early],
      [
        block('2026-12-29', 900, { task_id: late.id }),
        block('2026-12-29', 540, { task_id: early.id }),
        block('2026-12-29', 720, { label: 'Lunch' }),
        block('2026-12-29', 600, { label: 'Gone', deleted: true }),
      ],
      [],
      TODAY,
    )
    expect(titles(days[0].tasks)).toEqual(['early', 'late', 'loose'])
    expect(days[0].events.map((b) => b.label)).toEqual(['Lunch'])
    expect(days[0].load.minutes).toBe(180)
  })

  it('separates what is overdue, later and undated, and leaves out what is done', () => {
    const ahead = lookAhead(
      [
        task('old', { scheduled_date: '2026-12-20' }),
        task('missed deadline', { due_date: '2026-12-27' }),
        task('today', { scheduled_date: TODAY }),
        task('far', { scheduled_date: '2027-01-20' }),
        task('next week', { due_date: '2027-01-05' }),
        task('same week', { scheduled_date: '2027-01-07' }),
        task('someday'),
        task('finished', { scheduled_date: '2026-12-29', done: true }),
      ],
      [],
      [],
      TODAY,
    )
    expect(titles(ahead.overdue)).toEqual(['old', 'missed deadline'])
    expect(ahead.days.flatMap((d) => titles(d.tasks))).toEqual([])
    expect(ahead.later.map((w) => [w.week, titles(w.tasks)])).toEqual([
      ['2027-01-04', ['next week', 'same week']],
      ['2027-01-18', ['far']],
    ])
    expect(titles(ahead.undated)).toEqual(['someday'])
  })

  it('lists exams on their day', () => {
    const exam = { id: 'e', name: 'Cardiology', date: '2026-12-31', deleted: false } as Exam
    expect(lookAhead([], [], [exam], TODAY).days[2].exams).toEqual([exam])
  })
})
