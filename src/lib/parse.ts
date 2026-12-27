import { addDays, parseISODate } from './dates'
import type { Area, Recurrence } from './types'

export interface Parsed {
  title: string
  area_id: string | null
  scheduled_date: string | null
  due_date: string | null
  priority: number
  estimate_min: number | null
  /** Minutes from midnight when a time was given (`at 14:30`, `at 3pm`). */
  start_min: number | null
  jira_key: string | null
  jira_url: string | null
  recurrence: Recurrence | null
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const JIRA_KEY = /^[A-Z][A-Z0-9]{1,9}-\d+$/
const JIRA_URL = /^https?:\/\/\S+\/browse\/([A-Z][A-Z0-9]{1,9}-\d+)\S*$/

const WEEKDAYS_FULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** Matches a three-letter abbreviation or the full day name only. */
const weekdayIndex = (word: string): number => {
  const w = word.toLowerCase()
  const short = WEEKDAYS.indexOf(w)
  return short >= 0 ? short : WEEKDAYS_FULL.indexOf(w)
}

/** Next occurrence of a weekday strictly after `today`. */
const nextWeekday = (today: string, dow: number): string => {
  const cur = parseISODate(today).getDay()
  const delta = (dow - cur + 7) % 7 || 7
  return addDays(today, delta)
}

const parseDateWord = (words: string[], i: number, today: string): { date: string; used: number } | null => {
  const w = words[i].toLowerCase()
  if (w === 'today' || w === 'tod') return { date: today, used: 1 }
  if (w === 'tomorrow' || w === 'tmr' || w === 'tmrw') return { date: addDays(today, 1), used: 1 }
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return { date: w, used: 1 }
  const dow = weekdayIndex(w)
  if (dow >= 0) return { date: nextWeekday(today, dow), used: 1 }
  const next = words[i + 1]?.toLowerCase()
  if (w === 'next' && next === 'week') return { date: nextWeekday(today, 1), used: 2 }
  if (w === 'in' && next && /^\d+$/.test(next)) {
    const unit = words[i + 2]?.toLowerCase()
    if (unit === 'day' || unit === 'days') return { date: addDays(today, Number(next)), used: 3 }
    if (unit === 'week' || unit === 'weeks') return { date: addDays(today, Number(next) * 7), used: 3 }
  }
  return null
}

const parseEstimate = (w: string): number | null => {
  const m = /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)m)?$/i.exec(w)
  if (!m || (!m[1] && !m[2])) return null
  const min = Math.round(Number(m[1] ?? 0) * 60) + Number(m[2] ?? 0)
  return min > 0 ? min : null
}

const UNIT_MIN: Record<string, number> = {
  m: 1, min: 1, mins: 1, minute: 1, minutes: 1,
  h: 60, hr: 60, hrs: 60, hour: 60, hours: 60,
}

/** Spoken durations: `30 minutes`, `2 hours`, `an hour`, `half an hour`. */
const parseSpokenEstimate = (words: string[], i: number): { min: number; used: number } | null => {
  const w = words[i].toLowerCase()
  const next = words[i + 1]?.toLowerCase()
  if (w === 'half' && (next === 'an' || next === 'a') && words[i + 2]?.toLowerCase() === 'hour') {
    return { min: 30, used: 3 }
  }
  if (!next || !(next in UNIT_MIN)) return null
  const amount = w === 'an' || w === 'a' ? 1 : /^\d+(\.\d+)?$/.test(w) ? Number(w) : null
  if (amount === null) return null
  const min = Math.round(amount * UNIT_MIN[next])
  return min > 0 ? { min, used: 2 } : null
}

const parseClock = (w: string): number | null => {
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/i.exec(w)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  const ap = m[3]?.toLowerCase()
  if (!ap && !m[2]) return null
  if (ap === 'pm' && h < 12) h += 12
  if (ap === 'am' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

const parseRecurrence = (words: string[], i: number): { rule: Recurrence; used: number } | null => {
  const w = words[i].toLowerCase()
  if (w === 'daily') return { rule: 'daily', used: 1 }
  if (w === 'weekly') return { rule: 'weekly', used: 1 }
  if (w === 'monthly') return { rule: 'monthly', used: 1 }
  if (w === 'every') {
    const n = words[i + 1]?.toLowerCase()
    if (n === 'day') return { rule: 'daily', used: 2 }
    if (n === 'weekday') return { rule: 'weekdays', used: 2 }
    if (n === 'week') return { rule: 'weekly', used: 2 }
    if (n === 'month') return { rule: 'monthly', used: 2 }
  }
  return null
}

/**
 * Parses a quick-capture line. Recognised tokens are removed from the title:
 * `#area`, `p1`..`p3`, dates (`today`, `tomorrow`, `fri`, `next week`, `in 3 days`,
 * `2027-01-04`), `due <date>`, `at 14:30` / `at 3pm`, estimates (`30m`, `1h30m`,
 * `30 minutes`, `an hour`),
 * recurrence (`daily`, `every weekday`), Jira keys and browse URLs.
 */
export function parseCapture(text: string, areas: Area[], today: string): Parsed {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const out: Parsed = {
    title: '',
    area_id: null,
    scheduled_date: null,
    due_date: null,
    priority: 0,
    estimate_min: null,
    start_min: null,
    jira_key: null,
    jira_url: null,
    recurrence: null,
  }
  const title: string[] = []

  for (let i = 0; i < words.length; i++) {
    const w = words[i]

    if (w.startsWith('#') && w.length > 1) {
      const name = w.slice(1).toLowerCase()
      const area = areas.find((a) => a.name.toLowerCase().startsWith(name))
      if (area) {
        out.area_id = area.id
        continue
      }
    }

    const pri = /^p([123])$/i.exec(w)
    if (pri) {
      out.priority = 4 - Number(pri[1])
      continue
    }

    const url = JIRA_URL.exec(w)
    if (url) {
      out.jira_url = w
      out.jira_key = url[1]
      continue
    }
    if (JIRA_KEY.test(w) && !out.jira_key) {
      out.jira_key = w
      title.push(w)
      continue
    }

    if (w.toLowerCase() === 'due' && words[i + 1]) {
      const d = parseDateWord(words, i + 1, today)
      if (d) {
        out.due_date = d.date
        i += d.used
        continue
      }
    }

    if ((w.toLowerCase() === 'at' || w === '@') && words[i + 1]) {
      const t = parseClock(words[i + 1]) ?? (/^\d{1,2}$/.test(words[i + 1]) ? Number(words[i + 1]) * 60 : null)
      if (t !== null && t < 1440) {
        out.start_min = t
        i += 1
        continue
      }
    }

    const rec = parseRecurrence(words, i)
    if (rec) {
      out.recurrence = rec.rule
      i += rec.used - 1
      continue
    }

    const d = parseDateWord(words, i, today)
    if (d) {
      out.scheduled_date = d.date
      i += d.used - 1
      continue
    }

    const spoken = parseSpokenEstimate(words, i)
    const est = spoken?.min ?? parseEstimate(w)
    if (est !== null) {
      out.estimate_min = est
      // "Gym for 1 hour": the "for" belongs to the duration, not the title.
      if (title.at(-1)?.toLowerCase() === 'for') title.pop()
      i += (spoken?.used ?? 1) - 1
      continue
    }

    title.push(w)
  }

  out.title = title.join(' ')
  if (out.start_min !== null && !out.scheduled_date) out.scheduled_date = today
  if (out.recurrence && !out.scheduled_date && !out.due_date) out.scheduled_date = today
  return out
}
