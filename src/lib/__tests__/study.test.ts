import { beforeEach, describe, expect, it } from 'vitest'
import { completeTask } from '../complete'
import { addDays, todayISO } from '../dates'
import { addExam, addReviews, addTask, addTopic, logLearning, deleteExam, generatePlan, live, toggleTask, useStore } from '../store'
import { countdown, examProgress, planSessions, reviewDates, topicPriority, upcomingExams } from '../study'
import type { Exam, Topic } from '../types'
import { useToast } from '../undo'

// A Monday.
const TODAY = '2026-12-28'
const state = () => useStore.getState()
const tasks = () => live(state().data.tasks)
const studies = () => live(state().data.studies)
const topic = (id: string, weight = 2, confidence = 3): Topic => ({ id, name: id, weight, confidence })
const exam = (over: Partial<Exam> = {}) => ({
  date: '2027-01-04',
  topics: [topic('a'), topic('b')],
  availability: [120, 120, 120, 120, 120, 120, 120],
  session_min: 60,
  ...over,
})

beforeEach(() => {
  state().reset(null)
  state().setSettings({ studyMode: false })
  useToast.getState().dismiss()
})

describe('topicPriority', () => {
  it.each([
    [2, 3, 4],
    [3, 1, 7],
    [1, 5, 1],
  ])('weight %i, confidence %i → %i', (weight, confidence, want) => {
    expect(topicPriority({ weight, confidence })).toBe(want)
  })
})

describe('planSessions', () => {
  it('fills each day up to the day before the exam', () => {
    const plan = planSessions(exam(), TODAY)
    expect(plan).toHaveLength(14)
    expect(plan[0].date).toBe(TODAY)
    expect(plan.at(-1)!.date).toBe('2027-01-03')
    expect(plan.every((s) => s.minutes === 60)).toBe(true)
  })

  it('shares sessions by priority and alternates rather than running one topic', () => {
    // Priorities 6 and 2: three sessions of a for each of b.
    const plan = planSessions(exam({ topics: [topic('a', 3, 2), topic('b', 1, 4)] }), TODAY)
    const count = (id: string) => plan.filter((s) => s.topic_id === id).length
    expect(count('a')).toBeGreaterThanOrEqual(10)
    expect(count('b')).toBeGreaterThanOrEqual(3)
    expect(plan.slice(0, 4).map((s) => s.topic_id)).toContain('b')
  })

  it('follows the hours of each weekday and keeps a short leftover as a session', () => {
    // Monday 90 minutes, nothing on the other days.
    const plan = planSessions(exam({ availability: [90, 0, 0, 0, 0, 0, 0] }), TODAY)
    expect(plan).toEqual([
      { date: TODAY, topic_id: 'a', minutes: 60 },
      { date: TODAY, topic_id: 'b', minutes: 30 },
    ])
  })

  it('leaves out time already studied and leftovers too short to use', () => {
    expect(planSessions(exam({ availability: [70, 0, 0, 0, 0, 0, 0] }), TODAY)).toHaveLength(1)
    expect(planSessions(exam({ availability: [120, 0, 0, 0, 0, 0, 0] }), TODAY, { [TODAY]: 60 })).toHaveLength(1)
  })

  it.each([
    ['no topics', { topics: [] }],
    ['unnamed topics', { topics: [{ ...topic('a'), name: ' ' }] }],
    ['an exam today', { date: TODAY }],
    ['a past exam', { date: '2026-12-01' }],
    ['no study time', { availability: [] }],
  ])('plans nothing for %s', (_, over) => {
    expect(planSessions(exam(over), TODAY)).toEqual([])
  })
})

describe('reviewDates', () => {
  it('reviews after 1, 3, 7 and 14 days', () => {
    expect(reviewDates(TODAY, null)).toEqual(['2026-12-29', '2026-12-31', '2027-01-04', '2027-01-11'])
  })
  it('stops before the exam', () => {
    expect(reviewDates(TODAY, '2027-01-04')).toEqual(['2026-12-29', '2026-12-31'])
  })
  it('ignores an exam that has passed', () => {
    expect(reviewDates(TODAY, '2026-12-01')).toHaveLength(4)
  })
})

describe('countdown', () => {
  it.each([
    [TODAY, 'today'],
    ['2026-12-29', 'tomorrow'],
    ['2027-01-09', 'in 12 days'],
    ['2026-12-27', 'yesterday'],
    ['2026-12-25', '3 days ago'],
  ])('%s → %s', (date, want) => {
    expect(countdown(date, TODAY)).toBe(want)
  })
})

describe('upcomingExams', () => {
  it('lists exams from today on, soonest first', () => {
    const [late, old, soon] = [addExam('Late', '2027-03-01'), addExam('Old', '2026-12-01'), addExam('Soon', TODAY)]
    expect(upcomingExams(live(state().data.exams), TODAY).map((e) => e.id)).toEqual([soon.id, late.id])
    expect(old.date < TODAY).toBe(true)
  })
})

describe('study plan in the store', () => {
  const setUp = () => {
    const e = addExam('Cardiology', '2027-01-04')
    addTopic(e.id, 'Arrhythmias')
    addTopic(e.id, 'Heart failure')
    state().patch('exams', e.id, { availability: [60, 60, 0, 0, 0, 0, 0] })
    return e
  }

  it('creates a dated study task and a link for each session', () => {
    const e = setUp()
    expect(generatePlan(e.id, TODAY)).toBe(2)
    expect(tasks().map((t) => [t.title, t.scheduled_date, t.estimate_min]).sort()).toEqual([
      ['Study: Arrhythmias', '2026-12-28', 60],
      ['Study: Heart failure', '2026-12-29', 60],
    ].sort())
    expect(studies()).toHaveLength(2)
    expect(examProgress(e.id, studies(), state().data.tasks)).toEqual({ done: 0, total: 2, leftMin: 120 })
  })

  it('planning again keeps finished sessions and replaces the open ones', () => {
    const e = setUp()
    generatePlan(e.id, TODAY)
    const first = tasks().find((t) => t.scheduled_date === TODAY)!
    toggleTask(first.id, TODAY)
    state().patch('exams', e.id, { availability: [60, 60, 60, 0, 0, 0, 0] })
    // Today's hour is already studied, so today gets no second session.
    expect(generatePlan(e.id, TODAY)).toBe(2)
    expect(state().data.tasks[first.id]).toMatchObject({ done: true, deleted: false })
    expect(tasks().filter((t) => !t.done).map((t) => t.scheduled_date).sort()).toEqual([
      '2026-12-29',
      '2026-12-30',
    ])
    expect(examProgress(e.id, studies(), state().data.tasks)).toMatchObject({ done: 1, total: 3 })
  })

  it('the first exam gets a Study area, reusing one that exists', () => {
    const e = addExam('Cardiology', '2027-01-04')
    const areas = live(state().data.areas)
    expect(areas.map((a) => a.name)).toEqual(['Study'])
    expect(e.area_id).toBe(areas[0].id)
    state().remove('exams', e.id)
    expect(addExam('Renal', '2027-02-01').area_id).toBe(areas[0].id)
    expect(live(state().data.areas)).toHaveLength(1)
  })

  it('uses the exam area and copies study hours to the next exam', () => {
    const e = setUp()
    state().patch('exams', e.id, { area_id: 'area-1', session_min: 45 })
    generatePlan(e.id, TODAY)
    expect(tasks().every((t) => t.area_id === 'area-1')).toBe(true)
    expect(addExam('Renal', '2027-02-01')).toMatchObject({ availability: [60, 60, 0, 0, 0, 0, 0], session_min: 45, area_id: 'area-1' })
  })

  it('adds reviews before the exam once, and none for a review itself', () => {
    const e = setUp()
    generatePlan(e.id, TODAY)
    const session = tasks().find((t) => t.scheduled_date === TODAY)!
    expect(addReviews(session.id, TODAY)).toBe(2)
    const reviews = tasks().filter((t) => t.title === 'Review: Arrhythmias')
    expect(reviews.map((t) => [t.scheduled_date, t.estimate_min])).toEqual([
      ['2026-12-29', 20],
      ['2026-12-31', 20],
    ])
    expect(addReviews(session.id, TODAY)).toBe(0)
    expect(addReviews(reviews[0].id, TODAY)).toBe(0)
    // Replanning leaves reviews alone.
    generatePlan(e.id, TODAY)
    expect(tasks().filter((t) => t.title.startsWith('Review:'))).toHaveLength(2)
  })

  it('deleting an exam removes its open sessions and keeps finished ones as tasks', () => {
    const e = setUp()
    generatePlan(e.id, TODAY)
    const first = tasks().find((t) => t.scheduled_date === TODAY)!
    toggleTask(first.id, TODAY)
    deleteExam(e.id)
    expect(tasks().map((t) => t.id)).toEqual([first.id])
    expect(studies()).toEqual([])
    expect(live(state().data.exams)).toEqual([])
  })
})

describe('completeTask', () => {
  const session = () => {
    // Relative to the real date: completing uses the clock.
    const e = addExam('Cardiology', addDays(todayISO(), 60))
    addTopic(e.id, 'Arrhythmias')
    generatePlan(e.id)
    return tasks()[0]
  }

  it('offers reviews for a study session only in study mode', () => {
    const t = session()
    completeTask(t.id)
    expect(state().data.tasks[t.id].done).toBe(true)
    expect(useToast.getState().toast?.action).toBeUndefined()

    toggleTask(t.id)
    state().setSettings({ studyMode: true })
    completeTask(t.id)
    expect(useToast.getState().toast?.action?.label).toBe('Add reviews')
  })

  it('adds the reviews from the offer, and undo takes them away', () => {
    state().setSettings({ studyMode: true })
    const t = session()
    const before = tasks().length
    completeTask(t.id)
    useToast.getState().toast!.action!.run()
    expect(useToast.getState().toast!.message).toBe('Added 4 reviews')
    expect(tasks()).toHaveLength(before + 4)
    useToast.getState().toast!.undo!()
    expect(tasks()).toHaveLength(before)
  })

  it('does not offer reviews for an ordinary task', () => {
    state().setSettings({ studyMode: true })
    const t = addTask({ title: 'Buy milk' })
    completeTask(t.id)
    expect(useToast.getState().toast).toMatchObject({ message: 'Completed “Buy milk”', action: undefined })
  })
})

describe('logLearning', () => {
  it('creates the Learning log note once and adds to it after', () => {
    expect(logLearning('  ', TODAY)).toBeNull()
    const note = logLearning('First', TODAY)!
    expect(logLearning('Second', TODAY)!.id).toBe(note.id)
    const notes = live(state().data.notes)
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toBe(`Learning log\n\n${TODAY}\n- First\n- Second`)
  })
})
