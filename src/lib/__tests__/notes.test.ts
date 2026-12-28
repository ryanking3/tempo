import { describe, expect, it } from 'vitest'
import { appendLog, listNotes, logEntries, notePreview, noteTitle } from '../notes'
import type { Note } from '../types'

const note = (id: string, body: string, updated_at: string, deleted = false): Note => ({
  id,
  body,
  created_at: updated_at,
  updated_at,
  deleted,
})

describe('noteTitle / notePreview', () => {
  it.each([
    ['Trip ideas\nLisbon in May\nBook flights', 'Trip ideas', 'Lisbon in May Book flights'],
    ['\n\n  Indented title  \nbody', 'Indented title', 'body'],
    ['Only a title', 'Only a title', ''],
    ['', 'New note', ''],
    ['   \n  ', 'New note', ''],
  ])('%j', (body, title, preview) => {
    expect(noteTitle(body)).toBe(title)
    expect(notePreview(body)).toBe(preview)
  })
})

describe('listNotes', () => {
  const notes = [
    note('a', 'Groceries\nmilk, eggs', '2026-12-27T10:00:00Z'),
    note('b', 'Trip ideas\nLisbon', '2026-12-28T09:00:00Z'),
    note('c', 'Old\ndeleted one', '2026-12-28T12:00:00Z', true),
  ]

  it('puts the most recently edited first and leaves out deleted notes', () => {
    expect(listNotes(notes).map((n) => n.id)).toEqual(['b', 'a'])
  })

  it.each([
    ['lisbon', ['b']],
    ['  EGGS ', ['a']],
    ['i', ['b', 'a']],
    ['nothing', []],
  ])('search %j', (query, ids) => {
    expect(listNotes(notes, query).map((n) => n.id)).toEqual(ids)
  })
})

describe('learning log', () => {
  it('starts the note, then lists a day under its heading with the newest day first', () => {
    let body = appendLog('', '2026-12-28', 'Murmurs: timing first')
    expect(body).toBe('Learning log\n\n2026-12-28\n- Murmurs: timing first')
    body = appendLog(body, '2026-12-28', ' Check potassium\nbefore digoxin ')
    body = appendLog(body, '2026-12-29', 'ECG axis')
    expect(body).toBe(
      'Learning log\n\n2026-12-29\n- ECG axis\n\n2026-12-28\n- Murmurs: timing first\n- Check potassium before digoxin',
    )
    expect(logEntries(body, '2026-12-28')).toEqual(['Murmurs: timing first', 'Check potassium before digoxin'])
    expect(logEntries(body, '2026-12-30')).toEqual([])
  })

  it('keeps text the owner wrote in the note', () => {
    const body = appendLog('Learning log\nMy own intro line\n', '2026-12-28', 'A')
    expect(body).toBe('Learning log\n\n2026-12-28\n- A\n\nMy own intro line')
  })
})
