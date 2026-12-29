import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayISO } from '../dates'
import { addBlock, addExam, addNote, addTask, addTopic, deleteTask, generatePlan, live, restoreNote, restoreTask, useStore } from '../store'
import { trashed } from '../trash'

const state = () => useStore.getState()
const list = (today = todayISO()) => trashed(state().data, today).map((t) => `${t.kind}:${t.title}`)

beforeEach(() => state().reset(null))

describe('trashed', () => {
  it('lists deleted tasks and notes, but not subtasks or empty notes', () => {
    const t = addTask({ title: 'Parent' })
    addTask({ title: 'Child', parent_id: t.id })
    addTask({ title: 'Kept' })
    const n = addNote('Trip ideas\nLisbon')
    const empty = addNote('')
    deleteTask(t.id)
    state().remove('notes', n.id)
    state().remove('notes', empty.id)
    expect(list().sort()).toEqual(['note:Trip ideas', 'task:Parent'])
  })

  it('drops items after 30 days', () => {
    deleteTask(addTask({ title: 'Old' }).id)
    expect(list(addDays(todayISO(), 30))).toHaveLength(1)
    expect(list(addDays(todayISO(), 31))).toEqual([])
  })

  it('leaves out study sessions removed by planning again', () => {
    const e = addExam('Cardiology', '2027-01-04')
    addTopic(e.id, 'Arrhythmias')
    generatePlan(e.id, '2026-12-28')
    generatePlan(e.id, '2026-12-28')
    expect(list()).toEqual([])
  })
})

describe('restore', () => {
  it('brings a task back with its subtasks and time blocks', () => {
    const t = addTask({ title: 'Parent', scheduled_date: '2026-12-29' })
    addTask({ title: 'Child', parent_id: t.id })
    addBlock({ date: '2026-12-29', start_min: 600, duration_min: 30, task_id: t.id, label: '' })
    deleteTask(t.id)
    expect(live(state().data.tasks)).toEqual([])
    restoreTask(t.id)
    expect(live(state().data.tasks).map((x) => x.title).sort()).toEqual(['Child', 'Parent'])
    expect(live(state().data.blocks)).toHaveLength(1)
    expect(list()).toEqual([])
  })

  it('brings a note back', () => {
    const n = addNote('Keep me')
    state().remove('notes', n.id)
    restoreNote(n.id)
    expect(live(state().data.notes)).toHaveLength(1)
  })
})
