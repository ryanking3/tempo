import { addDays, toISODate } from './dates'
import { noteTitle } from './notes'
import type { Data } from './types'

/** How long a deleted item stays on offer. */
export const TRASH_DAYS = 30

export interface Trashed {
  kind: 'task' | 'note'
  id: string
  title: string
  /** When it was deleted (its last change). */
  at: string
}

/**
 * Tasks and notes deleted in the last 30 days, newest first. Subtasks come
 * back with their task, and study sessions removed by re-planning are left
 * out, since planning again recreates them.
 */
export function trashed(data: Data, today: string): Trashed[] {
  const since = addDays(today, -TRASH_DAYS)
  const recent = (r: { deleted: boolean; updated_at: string }) =>
    r.deleted && toISODate(new Date(r.updated_at)) >= since
  const study = new Set(Object.values(data.studies).map((s) => s.task_id))
  const out: Trashed[] = []
  for (const t of Object.values(data.tasks)) {
    if (recent(t) && !t.parent_id && !study.has(t.id)) out.push({ kind: 'task', id: t.id, title: t.title, at: t.updated_at })
  }
  for (const n of Object.values(data.notes)) {
    if (recent(n) && n.body.trim()) out.push({ kind: 'note', id: n.id, title: noteTitle(n.body), at: n.updated_at })
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
