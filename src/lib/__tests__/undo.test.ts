import { beforeEach, describe, expect, it } from 'vitest'
import { addBlock, addTask, deleteTask, live, toggleTask, useStore } from '../store'
import { undoable, useToast } from '../undo'

const state = () => useStore.getState()
const tasks = () => live(state().data.tasks)
const undo = () => useToast.getState().toast!.undo!()

beforeEach(() => {
  state().reset(null)
  useToast.getState().dismiss()
})

describe('undoable', () => {
  it('shows the message', () => {
    undoable('Did a thing', () => {})
    expect(useToast.getState().toast).toMatchObject({ message: 'Did a thing' })
  })

  it('reopens a completed task', () => {
    const t = addTask({ title: 'A' })
    undoable('Completed', () => toggleTask(t.id, '2026-12-27'))
    expect(state().data.tasks[t.id].done).toBe(true)
    undo()
    expect(state().data.tasks[t.id]).toMatchObject({ done: false, done_at: null })
  })

  it('undoing a recurring completion removes the next occurrence and restores the repeat', () => {
    const t = addTask({ title: 'Stretch', recurrence: 'daily', scheduled_date: '2026-12-27' })
    undoable('Completed', () => toggleTask(t.id, '2026-12-27'))
    expect(tasks()).toHaveLength(2)
    undo()
    expect(tasks()).toMatchObject([{ id: t.id, done: false, recurrence: 'daily' }])
  })

  it('restores a deleted task with its subtasks and blocks', () => {
    const t = addTask({ title: 'Parent' })
    addTask({ title: 'Child', parent_id: t.id })
    addBlock({ date: '2026-12-27', start_min: 600, duration_min: 30, task_id: t.id, label: '' })
    undoable('Deleted', () => deleteTask(t.id))
    expect(tasks()).toEqual([])
    undo()
    expect(tasks().map((x) => x.title).sort()).toEqual(['Child', 'Parent'])
    expect(live(state().data.blocks)).toHaveLength(1)
  })

  it('writes the restored rows as new changes so they sync', () => {
    const t = addTask({ title: 'A' })
    useStore.setState({ dirty: [] })
    undoable('Deleted', () => deleteTask(t.id))
    useStore.setState({ dirty: [] })
    undo()
    expect(state().dirty).toEqual([`tasks:${t.id}`])
  })

  it('leaves rows the change did not touch alone', () => {
    const a = addTask({ title: 'A' })
    const b = addTask({ title: 'B' })
    const untouched = state().data.tasks[b.id]
    undoable('Completed', () => toggleTask(a.id, '2026-12-27'))
    undo()
    expect(state().data.tasks[b.id]).toBe(untouched)
  })
})
