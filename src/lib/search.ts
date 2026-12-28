import { formatTime } from './dates'
import { noteTitle, notePreview } from './notes'
import type { Data, Task } from './types'

export type Scope = 'all' | 'tasks' | 'backlog' | 'done' | 'calendar' | 'notes'

export interface Result {
  kind: 'task' | 'block' | 'note'
  id: string
  title: string
  /** Secondary line: where the match was, or what the item is. */
  detail: string
  /** Day to jump to, for tasks with a day and for blocks. */
  date: string | null
  done: boolean
}

/** A task nobody has given a day or a deadline. */
export const isBacklog = (t: Task): boolean =>
  !t.deleted && !t.done && !t.parent_id && !t.scheduled_date && !t.due_date

const LIMIT = 60
const KIND_ORDER = { task: 0, block: 1, note: 2 }

/**
 * Finds tasks, time blocks and notes containing every word of the query
 * (case-insensitive, any order). With no query, only the Backlog and Done
 * scopes list anything: they are browsable lists in their own right.
 */
export function search(data: Data, query: string, scope: Scope = 'all'): Result[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (...fields: (string | null | undefined)[]) => {
    const text = fields.filter(Boolean).join('\n').toLowerCase()
    return words.every((w) => text.includes(w))
  }
  const inTitle = (title: string) => words.length > 0 && words.every((w) => title.toLowerCase().includes(w))
  if (!words.length && scope !== 'backlog' && scope !== 'done') return []

  const out: (Result & { rank: number; at: number })[] = []
  const wantTasks = scope === 'all' || scope === 'tasks' || scope === 'backlog' || scope === 'done'

  if (wantTasks) {
    for (const t of Object.values(data.tasks)) {
      if (t.deleted) continue
      if (scope === 'backlog' && !isBacklog(t)) continue
      if (scope === 'done' && !t.done) continue
      if (!matches(t.title, t.notes, t.jira_key)) continue
      const area = t.area_id ? data.areas[t.area_id]?.name : null
      const when = t.scheduled_date ?? t.due_date
      out.push({
        kind: 'task',
        id: t.id,
        title: t.title,
        detail: [t.done ? 'Done' : when ? null : 'Backlog', area, !inTitle(t.title) && words.length ? 'in notes' : null]
          .filter(Boolean)
          .join(' · '),
        date: when,
        done: t.done,
        // Open tasks first, then title matches before matches in the notes.
        rank: (t.done ? 2 : 0) + (inTitle(t.title) || !words.length ? 0 : 1),
        at: Date.parse(t.updated_at) || 0,
      })
    }
  }

  if (scope === 'all' || scope === 'calendar') {
    for (const b of Object.values(data.blocks)) {
      if (b.deleted) continue
      const task = b.task_id ? data.tasks[b.task_id] : undefined
      // A task's block is found through its task unless the calendar is what is being searched.
      if (task && scope !== 'calendar') continue
      if (b.task_id && (!task || task.deleted)) continue
      const title = task?.title ?? b.label
      if (!title || !matches(title)) continue
      out.push({
        kind: 'block',
        id: b.id,
        title,
        detail: `${formatTime(b.start_min)}–${formatTime(b.start_min + b.duration_min)}`,
        date: b.date,
        done: Boolean(task?.done),
        rank: 1,
        at: Date.parse(b.date) || 0,
      })
    }
  }

  if (scope === 'all' || scope === 'notes') {
    for (const n of Object.values(data.notes)) {
      if (n.deleted || !matches(n.body)) continue
      out.push({
        kind: 'note',
        id: n.id,
        title: noteTitle(n.body),
        detail: notePreview(n.body) || 'Note',
        date: null,
        done: false,
        rank: inTitle(noteTitle(n.body)) ? 0 : 1,
        at: Date.parse(n.updated_at) || 0,
      })
    }
  }

  return out
    // Equally good matches: tasks, then calendar blocks, then notes; newest first within each.
    .sort((a, b) => a.rank - b.rank || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.at - a.at)
    .slice(0, LIMIT)
    .map(({ rank: _rank, at: _at, ...result }) => result)
}
