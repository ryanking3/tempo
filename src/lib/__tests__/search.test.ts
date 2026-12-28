import { describe, expect, it } from 'vitest'
import { isBacklog, search, type Scope } from '../search'
import { emptyData, type Block, type Data, type Note, type Task } from '../types'

const task = (id: string, fields: Partial<Task>): Task =>
  ({
    id,
    title: id,
    notes: '',
    area_id: null,
    parent_id: null,
    done: false,
    due_date: null,
    scheduled_date: null,
    jira_key: null,
    deleted: false,
    updated_at: '2026-12-28T10:00:00Z',
    ...fields,
  }) as Task

const data: Data = {
  ...emptyData(),
  areas: { w: { id: 'w', name: 'Work', color: '#000', sort: 0, archived: false, deleted: false, updated_at: '' } },
  tasks: Object.fromEntries(
    [
      task('t1', { title: 'Write design doc', notes: 'cover the sync conflicts', area_id: 'w', scheduled_date: '2026-12-28' }),
      task('t2', { title: 'Sync with Sam', jira_key: 'POD-123' }),
      task('t3', { title: 'Old sync job', done: true, scheduled_date: '2026-12-20' }),
      task('t4', { title: 'Deleted sync thing', deleted: true }),
      task('t5', { title: 'Buy milk', due_date: '2026-12-30' }),
      task('t6', { title: 'Child of nothing', parent_id: 't2' }),
    ].map((t) => [t.id, t]),
  ),
  blocks: {
    b1: { id: 'b1', date: '2026-12-28', start_min: 600, duration_min: 60, task_id: 't1', label: '', deleted: false, updated_at: '' } as Block,
    b2: { id: 'b2', date: '2026-12-29', start_min: 780, duration_min: 60, task_id: null, label: 'Lunch and sync', deleted: false, updated_at: '' } as Block,
  },
  notes: {
    n1: { id: 'n1', body: 'Trip ideas\nLisbon in May', created_at: '', updated_at: '2026-12-28T09:00:00Z', deleted: false } as Note,
    n2: { id: 'n2', body: 'Sync notes\nlast write wins', created_at: '', updated_at: '2026-12-28T11:00:00Z', deleted: false } as Note,
  },
}

const ids = (query: string, scope?: Scope) => search(data, query, scope).map((r) => `${r.kind}:${r.id}`)

describe('isBacklog', () => {
  it.each([
    ['t2', true],
    ['t1', false],
    ['t3', false],
    ['t4', false],
    ['t5', false],
    ['t6', false],
  ])('%s -> %s', (id, expected) => expect(isBacklog(data.tasks[id])).toBe(expected))
})

describe('search', () => {
  it('finds open title matches first, then notes matches, then done; across tasks, labels and notes', () => {
    expect(ids('sync')).toEqual(['task:t2', 'note:n2', 'task:t1', 'block:b2', 'task:t3'])
  })

  it('needs every word, in any order and any case', () => {
    expect(ids('DOC design')).toEqual(['task:t1'])
    expect(ids('design milk')).toEqual([])
  })

  it('searches Jira keys and note bodies', () => {
    expect(ids('pod-123')).toEqual(['task:t2'])
    expect(ids('lisbon')).toEqual(['note:n1'])
  })

  it.each([
    ['sync', 'tasks', ['task:t2', 'task:t1', 'task:t3']],
    ['sync', 'notes', ['note:n2']],
    ['sync', 'done', ['task:t3']],
    ['sync', 'backlog', ['task:t2']],
    // The calendar scope finds a task through its block as well as free-form labels.
    ['sync', 'calendar', ['block:b2']],
    ['design', 'calendar', ['block:b1']],
  ] as const)('%s in %s', (query, scope, expected) => {
    expect(ids(query, scope)).toEqual(expected)
  })

  it('lists nothing without a query, except in the Backlog and Done scopes', () => {
    expect(ids('')).toEqual([])
    expect(ids('  ', 'notes')).toEqual([])
    expect(ids('', 'backlog')).toEqual(['task:t2'])
    expect(ids('', 'done')).toEqual(['task:t3'])
  })

  it('says where a match was and when the item is', () => {
    const [byNotes] = search(data, 'conflicts')
    expect(byNotes).toMatchObject({ id: 't1', detail: 'Work · in notes', date: '2026-12-28' })
    expect(search(data, 'lunch')[0]).toMatchObject({ kind: 'block', detail: '13:00–14:00', date: '2026-12-29' })
    expect(search(data, 'sam')[0]).toMatchObject({ detail: 'Backlog', date: null })
  })
})
