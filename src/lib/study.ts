import { addDays, daysBetween, weekdayIndex } from './dates'
import type { Exam, Study, Task, Topic } from './types'

/** Days after a study session to review it again. */
export const REVIEW_DAYS = [1, 3, 7, 14]
/** Minutes a review takes. */
export const REVIEW_MIN = 20
/** Shortest leftover on a day still worth a session. */
export const MIN_SESSION = 20
/** Default study minutes, Monday first. */
export const DEFAULT_AVAILABILITY = [120, 120, 120, 120, 120, 180, 0]
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface Session {
  date: string
  topic_id: string
  minutes: number
}

/** A heavier topic, or one you are less sure of, gets more sessions. */
export const topicPriority = (t: Pick<Topic, 'weight' | 'confidence'>): number =>
  Math.max(1, t.weight + (5 - t.confidence))

/**
 * Study sessions from `today` to the day before the exam. Each day is filled up
 * to its study time (less `taken` minutes already done that day) with sessions
 * shared between topics in proportion to their priority, spread evenly rather
 * than in runs.
 */
export function planSessions(
  exam: Pick<Exam, 'date' | 'topics' | 'availability' | 'session_min'>,
  today: string,
  taken: Record<string, number> = {},
): Session[] {
  const topics = exam.topics.filter((t) => t.name.trim())
  if (!topics.length) return []
  const length = Math.max(MIN_SESSION, exam.session_min)
  const total = topics.reduce((sum, t) => sum + topicPriority(t), 0)
  const credit = new Map(topics.map((t) => [t.id, 0]))
  const out: Session[] = []
  for (let date = today; date < exam.date; date = addDays(date, 1)) {
    let left = (exam.availability[weekdayIndex(date)] ?? 0) - (taken[date] ?? 0)
    while (left >= MIN_SESSION) {
      let pick = topics[0]
      for (const t of topics) {
        credit.set(t.id, credit.get(t.id)! + topicPriority(t))
        if (credit.get(t.id)! > credit.get(pick.id)!) pick = t
      }
      credit.set(pick.id, credit.get(pick.id)! - total)
      const minutes = Math.min(length, left)
      out.push({ date, topic_id: pick.id, minutes })
      left -= minutes
    }
  }
  return out
}

/** Review dates after `from`, stopping before the exam when it is still ahead. */
export function reviewDates(from: string, examDate: string | null): string[] {
  const dates = REVIEW_DAYS.map((d) => addDays(from, d))
  return examDate && examDate > from ? dates.filter((d) => d < examDate) : dates
}

/** "today", "tomorrow", "in 12 days", or "3 days ago". */
export function countdown(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

export interface Progress {
  done: number
  total: number
  /** Minutes of sessions still to do. */
  leftMin: number
}

/** Sessions and reviews for an exam (optionally one topic), counted from their tasks. */
export function examProgress(
  examId: string,
  studies: Study[],
  tasks: Record<string, Task>,
  topicId?: string,
): Progress {
  const p: Progress = { done: 0, total: 0, leftMin: 0 }
  for (const s of studies) {
    if (s.exam_id !== examId || (topicId !== undefined && s.topic_id !== topicId)) continue
    const task = tasks[s.task_id]
    if (!task || task.deleted) continue
    p.total++
    if (task.done) p.done++
    else p.leftMin += task.estimate_min ?? 0
  }
  return p
}

/** Exams on or after `today`, soonest first. */
export const upcomingExams = (exams: Exam[], today: string): Exam[] =>
  exams.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
