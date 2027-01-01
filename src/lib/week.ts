import { addDays, toISODate } from './dates'
import { checkedDates } from './habits'
import type { Data, Task } from './types'

export interface WeekSummary {
  /** Tasks finished in the week. */
  done: number
  /** Tasks planned for a day in the week and still open, in date order. */
  open: Task[]
  /** Focus-timer minutes on the tasks finished in the week. */
  focusMin: number
  areas: { id: string | null; name: string; color: string | null; done: number; focusMin: number }[]
  habits: { id: string; name: string; count: number; target: number }[]
  /** Study sessions and reviews finished in the week, by topic. */
  study: { key: string; exam: string; topic: string; sessions: number; minutes: number }[]
  /** The same study time added up for each exam, most time first. */
  exams: { id: string; name: string; sessions: number; minutes: number }[]
}

const live = <T extends { deleted: boolean }>(table: Record<string, T>): T[] =>
  Object.values(table).filter((r) => !r.deleted)

/** What happened in the seven days from `start` (a Monday). */
export function weekSummary(data: Data, start: string): WeekSummary {
  const end = addDays(start, 6)
  const inWeek = (date: string | null) => date !== null && date >= start && date <= end
  const tasks = live(data.tasks).filter((t) => !t.parent_id)
  const finished = tasks.filter((t) => t.done && t.done_at && inWeek(toISODate(new Date(t.done_at))))

  const areas = new Map<string | null, WeekSummary['areas'][number]>()
  for (const t of finished) {
    const area = t.area_id ? data.areas[t.area_id] : undefined
    const id = area && !area.deleted ? area.id : null
    const row = areas.get(id) ?? { id, name: area && id ? area.name : 'No area', color: id ? area!.color : null, done: 0, focusMin: 0 }
    row.done++
    row.focusMin += t.spent_min ?? 0
    areas.set(id, row)
  }

  const checks = live(data.checks)
  const habits = live(data.habits)
    .filter((h) => !h.archived && !h.routine_id)
    .sort((a, b) => a.sort - b.sort)
    .map((h) => {
      const dates = checkedDates(checks, h.id, h.target_count)
      let count = 0
      for (let i = 0; i < 7; i++) if (dates.has(addDays(start, i))) count++
      return { id: h.id, name: h.name, count, target: h.target_per_week }
    })

  const finishedIds = new Map(finished.map((t) => [t.id, t]))
  const study = new Map<string, WeekSummary['study'][number]>()
  for (const s of live(data.studies)) {
    const task = finishedIds.get(s.task_id)
    const exam = data.exams[s.exam_id]
    if (!task || !exam) continue
    const topic = exam.topics.find((t) => t.id === s.topic_id)?.name ?? 'Other'
    const key = `${exam.id}:${s.topic_id}`
    const row = study.get(key) ?? { key, exam: exam.name, topic, sessions: 0, minutes: 0 }
    row.sessions++
    // Time from the focus timer when it was used, else the planned length.
    row.minutes += task.spent_min || (task.estimate_min ?? 0)
    study.set(key, row)
  }

  const exams = new Map<string, WeekSummary['exams'][number]>()
  for (const row of study.values()) {
    const id = row.key.slice(0, row.key.indexOf(':'))
    const exam = exams.get(id) ?? { id, name: row.exam, sessions: 0, minutes: 0 }
    exam.sessions += row.sessions
    exam.minutes += row.minutes
    exams.set(id, exam)
  }

  return {
    done: finished.length,
    open: tasks
      .filter((t) => !t.done && inWeek(t.scheduled_date))
      .sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!) || a.sort - b.sort),
    focusMin: finished.reduce((sum, t) => sum + (t.spent_min ?? 0), 0),
    areas: [...areas.values()].sort((a, b) => b.done - a.done),
    habits,
    study: [...study.values()].sort((a, b) => b.minutes - a.minutes),
    exams: [...exams.values()].sort((a, b) => b.minutes - a.minutes),
  }
}
