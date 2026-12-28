import type { Note } from './types'

/** A note's first non-empty line, used as its title. */
export function noteTitle(body: string): string {
  const line = body.split('\n').find((l) => l.trim())
  return line?.trim() || 'New note'
}

/** The text after the title line, on one line, for the list preview. */
export function notePreview(body: string): string {
  const lines = body.split('\n').filter((l) => l.trim())
  return lines.slice(1).join(' ').trim()
}

/** Newest edit first; a search matches anywhere in the text, ignoring case. */
export function listNotes(notes: Note[], query = ''): Note[] {
  const q = query.trim().toLowerCase()
  return notes
    .filter((n) => !n.deleted && (!q || n.body.toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
}
