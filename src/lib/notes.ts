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

/** Title of the note the day review's learning log writes to. */
export const LOG_TITLE = 'Learning log'

/**
 * Adds a line to a learning-log note under a heading for `date`, newest day
 * first. A day that already has a heading gets the line at the end of its list.
 */
export function appendLog(body: string, date: string, text: string): string {
  const entry = `- ${text.trim().replace(/\s*\n\s*/g, ' ')}`
  const lines = body.trim() ? body.replace(/\s+$/, '').split('\n') : [LOG_TITLE]
  const at = lines.findIndex((l) => l.trim() === date)
  if (at !== -1) {
    let end = at + 1
    while (end < lines.length && lines[end].trim()) end++
    lines.splice(end, 0, entry)
    return lines.join('\n')
  }
  const title = lines.findIndex((l) => l.trim())
  const rest = lines.slice(title + 1)
  while (rest.length && !rest[0].trim()) rest.shift()
  return [...lines.slice(0, title + 1), '', date, entry, ...(rest.length ? ['', ...rest] : [])].join('\n')
}

/** The lines logged under `date` in a learning-log note. */
export function logEntries(body: string, date: string): string[] {
  const lines = body.split('\n')
  const at = lines.findIndex((l) => l.trim() === date)
  if (at === -1) return []
  const out: string[] = []
  for (let i = at + 1; i < lines.length && lines[i].trim(); i++) out.push(lines[i].replace(/^-\s*/, ''))
  return out
}
