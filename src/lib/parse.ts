import { addDays, parseISODate, toISODate, weekStart } from './dates'
import type { Area, Recurrence } from './types'

export interface Parsed {
  title: string
  area_id: string | null
  scheduled_date: string | null
  due_date: string | null
  priority: number
  estimate_min: number | null
  /** Minutes from midnight when a time was given (`at 14:30`, `3pm`, `2-3pm`). */
  start_min: number | null
  jira_key: string | null
  jira_url: string | null
  recurrence: Recurrence | null
}

type Hit<T> = { value: T; used: number } | null

const JIRA_KEY = /^[A-Z][A-Z0-9]{1,9}-\d+$/
const JIRA_URL = /^https?:\/\/\S+\/browse\/([A-Z][A-Z0-9]{1,9}-\d+)\S*$/

const names = (lists: string[][]): Record<string, number> =>
  Object.fromEntries(lists.flatMap((list, i) => list.map((n) => [n, i])))

/** Index is `Date.getDay()`. */
const WEEKDAY = names([
  ['sun', 'sunday'],
  ['mon', 'monday'],
  ['tue', 'tues', 'tuesday'],
  ['wed', 'weds', 'wednesday'],
  ['thu', 'thur', 'thurs', 'thursday'],
  ['fri', 'friday'],
  ['sat', 'saturday'],
])

const MONTH = names([
  ['jan', 'january'],
  ['feb', 'february'],
  ['mar', 'march'],
  ['apr', 'april'],
  ['may'],
  ['jun', 'june'],
  ['jul', 'july'],
  ['aug', 'august'],
  ['sep', 'sept', 'september'],
  ['oct', 'october'],
  ['nov', 'november'],
  ['dec', 'december'],
])

const NUMBER_WORD: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
}

/** A count: digits, a number word, or (where `article` allows) "a" / "an". */
const count = (w: string | undefined, article = false): number | null => {
  if (w === undefined) return null
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w)
  if (article && (w === 'a' || w === 'an')) return 1
  return NUMBER_WORD[w] ?? null
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Next occurrence of a weekday strictly after `today`. */
const nextWeekday = (today: string, dow: number): string => {
  const cur = parseISODate(today).getDay()
  return addDays(today, (dow - cur + 7) % 7 || 7)
}

/** That weekday today or later. */
const thisWeekday = (today: string, dow: number): string => {
  const cur = parseISODate(today).getDay()
  return addDays(today, (dow - cur + 7) % 7)
}

/** A real calendar date, or null (30 February). */
const ymd = (y: number, m: number, d: number): string | null => {
  const date = new Date(y, m, d)
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? toISODate(date) : null
}

/** A day and month with no year: the next time it comes round (29 February may be years off). */
const upcoming = (today: string, m: number, d: number, year?: number): string | null => {
  if (year !== undefined) return ymd(year, m, d)
  const y = parseISODate(today).getFullYear()
  for (let i = 0; i <= 8; i++) {
    const date = ymd(y + i, m, d)
    if (date && date >= today) return date
  }
  return null
}

/** The next time a day of the month comes round, skipping months too short for it. */
const upcomingDay = (today: string, d: number): string | null => {
  const t = parseISODate(today)
  for (let i = 0; i <= 12; i++) {
    const first = new Date(t.getFullYear(), t.getMonth() + i, 1)
    const date = ymd(first.getFullYear(), first.getMonth(), d)
    if (date && date >= today) return date
  }
  return null
}

const addMonths = (iso: string, n: number): string => {
  const d = parseISODate(iso)
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(d.getDate(), last))
  return toISODate(first)
}

const monthEnd = (iso: string): string => {
  const d = parseISODate(iso)
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** `5`, `5th`, `21st`: a day of the month. `strict` wants the ending. */
const dayOfMonth = (w: string | undefined, strict = false): number | null => {
  const m = w ? /^(\d{1,2})(st|nd|rd|th)?$/.exec(w) : null
  if (!m || (strict && !m[2])) return null
  const d = Number(m[1])
  return d >= 1 && d <= 31 ? d : null
}

const yearOf = (w: string | undefined): number | undefined => (w && /^20\d{2}$/.test(w) ? Number(w) : undefined)

/**
 * A date starting at word `i`. `loose` is for after `on`, `by` or `due`, where
 * a bare `5th` or `5/1` can only be a date.
 */
function dateAt(w: string[], i: number, today: string, loose = false): Hit<string> {
  const [a, b, c, d] = [w[i], w[i + 1], w[i + 2], w[i + 3]]
  const hit = (value: string | null, used: number): Hit<string> => (value ? { value, used } : null)

  if (a === 'today' || a === 'tod' || a === 'tonight') return hit(today, 1)
  if (a === 'tomorrow' || a === 'tmr' || a === 'tmrw') return hit(addDays(today, 1), 1)
  if (a === 'day' && b === 'after' && c === 'tomorrow') return hit(addDays(today, 2), 3)
  if (/^\d{4}-\d{2}-\d{2}$/.test(a)) return hit(a, 1)

  // 05/01/2027: day first.
  const slash = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(a)
  if (slash && (slash[3] || loose)) {
    const year = slash[3] ? Number(slash[3].length === 2 ? `20${slash[3]}` : slash[3]) : undefined
    return hit(upcoming(today, Number(slash[2]) - 1, Number(slash[1]), year), 1)
  }

  if (a in WEEKDAY) return hit(nextWeekday(today, WEEKDAY[a]), 1)
  if (a === 'this' && b in WEEKDAY) return hit(thisWeekday(today, WEEKDAY[b]), 2)
  // "Next Friday" is the Friday of next week, not the one in two days.
  if (a === 'next' && b in WEEKDAY) return hit(addDays(weekStart(today), 7 + ((WEEKDAY[b] + 6) % 7)), 2)
  if (a === 'next' && b === 'week') return hit(nextWeekday(today, 1), 2)
  if (a === 'next' && b === 'month') return hit(addMonths(`${today.slice(0, 8)}01`, 1), 2)
  if (a === 'this' && b === 'weekend') {
    const sunday = parseISODate(today).getDay() === 0
    return hit(sunday ? today : thisWeekday(today, 6), 2)
  }
  if (a === 'next' && b === 'weekend') return hit(addDays(weekStart(today), 12), 2)

  if (a === 'in') {
    const n = count(b, true)
    if (n !== null && Number.isInteger(n)) {
      if (c === 'day' || c === 'days') return hit(addDays(today, n), 3)
      if (c === 'week' || c === 'weeks') return hit(addDays(today, n * 7), 3)
      if (c === 'month' || c === 'months') return hit(addMonths(today, n), 3)
    }
  }

  if (a === 'eow') return hit(thisWeekday(today, 5), 1)
  if (a === 'eom') return hit(monthEnd(today), 1)
  if (a === 'end' && b === 'of') {
    const [unit, used] = c === 'the' ? [d, 4] : [c, 3]
    if (unit === 'week') return hit(thisWeekday(today, 5), used)
    if (unit === 'month') return hit(monthEnd(today), used)
  }

  // "Jan 5", "January 5th 2027".
  if (a in MONTH) {
    const day = dayOfMonth(b)
    if (day) {
      const year = yearOf(c)
      return hit(upcoming(today, MONTH[a], day, year), year ? 3 : 2)
    }
  }
  // "5 Jan", "5th of January", "the 5th of January 2027", and after on/by/due just "the 5th".
  const lead = a === 'the' ? 1 : 0
  const day = dayOfMonth(w[i + lead], lead === 1)
  if (day) {
    const of = w[i + lead + 1] === 'of' ? 1 : 0
    const month = w[i + lead + 1 + of]
    if (month in MONTH) {
      const year = yearOf(w[i + lead + 2 + of])
      return hit(upcoming(today, MONTH[month], day, year), lead + 2 + of + (year ? 1 : 0))
    }
    if (loose && dayOfMonth(w[i + lead], true)) {
      return hit(upcomingDay(today, day), lead + 1)
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Times
// ---------------------------------------------------------------------------

interface Clock {
  min: number
  /** Said which half of the day, or written as 24-hour. */
  sure: boolean
  /** More than a bare hour: has minutes, am/pm, or is a word like noon. */
  marked: boolean
}

/** `3pm`, `3:30pm`, `3.30pm`, `14:30`, `9`, `noon`. A bare hour from 1 to 7 is taken as the afternoon. */
function clockOf(word: string | undefined): Clock | null {
  if (!word) return null
  if (word === 'noon' || word === 'midday') return { min: 720, sure: true, marked: true }
  // "Midnight" alone is as likely a title word, so it needs its "at".
  if (word === 'midnight') return { min: 0, sure: true, marked: false }
  const m = /^(\d{1,2})(?:([:.])(\d{2}))?(am|pm|a|p)?$/.exec(word)
  if (!m) return null
  const ap = m[4]?.[0]
  // "3.30" needs its am/pm, or it is just a number.
  if (m[2] === '.' && !ap) return null
  let h = Number(m[1])
  const min = Number(m[3] ?? 0)
  if (min > 59 || h > 23 || (ap && (h > 12 || h === 0))) return null
  if (ap === 'p' && h < 12) h += 12
  if (ap === 'a' && h === 12) h = 0
  const written24 = !ap && (h > 12 || m[1].length === 2 || h === 0)
  if (!ap && !written24 && h >= 1 && h <= 7) h += 12
  return { min: h * 60 + min, sure: Boolean(ap) || written24, marked: Boolean(ap) || m[3] !== undefined }
}

/** Start and length of `from`–`to`, working out an unmarked half of the day from the other end. */
function span(from: Clock, to: Clock): { start: number; length: number } | null {
  let start = from.min
  let end = to.min
  if (to.sure && !from.sure) {
    // "11-1pm" starts in the morning; "2-3pm" in the afternoon.
    const hour = start % 720
    start = hour + (end >= 720 && hour < end - 720 ? 720 : 0)
    if (start >= end) start = hour
  } else if (!to.sure && end <= start && end < 720) end += 720
  return end > start ? { start, length: end - start } : null
}

/**
 * A time or a time range starting at word `i`: `at 3`, `3pm`, `14:30`,
 * `2-3pm`, `from 2 to 3pm`, `9:30 until 11`.
 */
function timeAt(w: string[], i: number): Hit<{ start: number; length: number | null }> {
  const lead = w[i] === 'at' || w[i] === '@' || w[i] === 'from' ? 1 : 0
  const first = w[i + lead]
  if (!first) return null

  const dash = /^(.+?)[-–—](.+)$/.exec(first)
  if (dash) {
    const [from, to] = [clockOf(dash[1]), clockOf(dash[2])]
    const range = from && to && (lead || from.marked || to.marked) ? span(from, to) : null
    return range ? { value: range, used: lead + 1 } : null
  }

  const from = clockOf(first)
  if (!from) return null
  const joiner = w[i + lead + 1]
  if (joiner === 'to' || joiner === 'until' || joiner === 'till' || joiner === '-' || joiner === '–') {
    const to = clockOf(w[i + lead + 2])
    const range = to && (lead || from.marked || to.marked) ? span(from, to) : null
    if (range) return { value: range, used: lead + 3 }
  }
  // Without "at", a bare number is not a time. "From 3" alone is not one either.
  if (w[i] === 'from' || (!lead && !from.marked)) return null
  return { value: { start: from.min, length: null }, used: lead + 1 }
}

// ---------------------------------------------------------------------------
// Durations
// ---------------------------------------------------------------------------

const MINUTES = ['m', 'min', 'mins', 'minute', 'minutes']
const HOURS = ['h', 'hr', 'hrs', 'hour', 'hours']

/** One word: `30m`, `90min`, `1h`, `1.5hrs`, `1h30`, `1h30m`. */
function compact(word: string): { min: number; part: 'h' | 'm' | 'both' } | null {
  const m = /^(?:(\d+(?:\.\d+)?)(?:h|hr|hrs|hour|hours))?(?:(\d+)(m|min|mins|minute|minutes)?)?$/.exec(word)
  if (!m || (!m[1] && !m[2]) || (!m[1] && !m[3])) return null
  const min = Math.round(Number(m[1] ?? 0) * 60) + Number(m[2] ?? 0)
  return min > 0 ? { min, part: m[1] && m[2] ? 'both' : m[1] ? 'h' : 'm' } : null
}

/**
 * A length of time starting at word `i`: `30m`, `1h 30m`, `45 mins`,
 * `two hours`, `an hour and a half`, `1 hour 30 minutes`, `half an hour`.
 */
function durationAt(w: string[], i: number): Hit<number> {
  const [a, b, c] = [w[i], w[i + 1], w[i + 2]]
  if (a === 'half' && (b === 'an' || b === 'a') && c === 'hour') return { value: 30, used: 3 }
  if (a === 'half' && b === 'hour') return { value: 30, used: 2 }

  const one = compact(a)
  if (one) {
    const more = one.part === 'h' && b ? compact(b) : null
    return more?.part === 'm' ? { value: one.min + more.min, used: 2 } : { value: one.min, used: 1 }
  }

  const amount = count(a, true)
  if (amount === null || !b) return null
  if (MINUTES.includes(b)) return amount > 0 ? { value: Math.round(amount), used: 2 } : null
  if (!HOURS.includes(b)) return null
  let min = Math.round(amount * 60)
  let used = 2
  if (c === 'and' && w[i + 3] === 'a' && w[i + 4] === 'half') {
    min += 30
    used = 5
  } else {
    // "1 hour 30 minutes", "1 hour and 30 minutes".
    const skip = c === 'and' ? 1 : 0
    const extra = count(w[i + 2 + skip])
    if (extra !== null && MINUTES.includes(w[i + 3 + skip])) {
      min += Math.round(extra)
      used = 4 + skip
    }
  }
  return min > 0 ? { value: min, used } : null
}

// ---------------------------------------------------------------------------
// Repeats and priority
// ---------------------------------------------------------------------------

function repeatAt(w: string[], i: number, today: string): Hit<{ rule: Recurrence; from?: string }> {
  const a = w[i]
  if (a === 'daily') return { value: { rule: 'daily' }, used: 1 }
  if (a === 'weekly') return { value: { rule: 'weekly' }, used: 1 }
  if (a === 'monthly') return { value: { rule: 'monthly' }, used: 1 }
  if (a === 'weekdays') return { value: { rule: 'weekdays' }, used: 1 }
  if (a !== 'every' && a !== 'each') return null
  const b = w[i + 1]
  if (b === 'day' || b === 'morning' || b === 'evening' || b === 'night') return { value: { rule: 'daily' }, used: 2 }
  if (b === 'weekday') return { value: { rule: 'weekdays' }, used: 2 }
  if (b === 'week') return { value: { rule: 'weekly' }, used: 2 }
  if (b === 'month') return { value: { rule: 'monthly' }, used: 2 }
  // "Every Monday": weekly, from the next Monday (today if it is one).
  if (b in WEEKDAY) return { value: { rule: 'weekly', from: thisWeekday(today, WEEKDAY[b]) }, used: 2 }
  return null
}

const LEVEL: Record<string, number> = { high: 3, top: 3, medium: 2, low: 1 }

function priorityAt(w: string[], i: number): Hit<number> {
  const a = w[i]
  const p = /^p([123])$/.exec(a)
  if (p) return { value: 4 - Number(p[1]), used: 1 }
  if (/^!{1,3}$/.test(a)) return { value: a.length, used: 1 }
  if (a in LEVEL && w[i + 1] === 'priority') return { value: LEVEL[a], used: 2 }
  return null
}

// ---------------------------------------------------------------------------

/**
 * Parses a quick-capture line. Recognised words are removed from the title:
 *
 * - area: `#work`
 * - priority: `p1`..`p3`, `!`..`!!!`, `high priority`
 * - day: `today`, `tomorrow`, `fri`, `next friday`, `this weekend`, `next week`,
 *   `in 3 days`, `in a month`, `5 jan`, `jan 5th`, `end of month`, `2027-01-04`,
 *   `05/01/2027`, with or without `on`
 * - due: `due fri`, `by friday`, `by the 5th`
 * - time: `at 3`, `3pm`, `14:30`, `noon`, a range `2-3pm` / `from 2 to 3pm`
 *   (which also sets the length), and `in 20 minutes` from `nowMin`
 * - length: `30m`, `1h 30m`, `90min`, `two hours`, `an hour and a half`
 * - repeat: `daily`, `every weekday`, `every monday`
 * - Jira keys and browse URLs
 *
 * Words inside double quotes are always kept as title.
 */
export function parseCapture(text: string, areas: Area[], today: string, nowMin?: number): Parsed {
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

  // Quoted words are title, whatever they say.
  const quoted = new Set<number>()
  for (let i = 0, open = false; i < words.length; i++) {
    const starts = !open && words[i].startsWith('"') && words[i].length > 1
    if (starts) open = true
    if (open) quoted.add(i)
    if (open && words[i].endsWith('"') && (!starts || words[i].length > 2)) open = false
  }
  // What each word is matched as: lower case, without the comma or stop dictation and typing leave on it.
  const w = words.map((word, i) => (quoted.has(i) ? '"' : word.toLowerCase().replace(/[,;]+$/, '').replace(/(\D)\.$/, '$1')))

  const title: string[] = []
  let length: number | null = null
  let rangeLength: number | null = null
  let repeatFrom: string | undefined

  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    if (quoted.has(i)) {
      title.push(word.replace(/^"|"$/g, ''))
      continue
    }
    const a = w[i]

    if (word.startsWith('#') && word.length > 1) {
      const name = a.slice(1)
      const area = areas.find((x) => x.name.toLowerCase().startsWith(name))
      if (area) {
        out.area_id = area.id
        continue
      }
    }

    const pri = priorityAt(w, i)
    if (pri) {
      out.priority = pri.value
      i += pri.used - 1
      continue
    }

    const url = JIRA_URL.exec(word)
    if (url) {
      out.jira_url = word
      out.jira_key = url[1]
      continue
    }
    if (JIRA_KEY.test(word) && !out.jira_key) {
      out.jira_key = word
      title.push(word)
      continue
    }

    if (a === 'due' || a === 'by') {
      const d = dateAt(w, i + 1, today, true)
      if (d) {
        out.due_date = d.value
        i += d.used
        continue
      }
    }

    // "In 20 minutes", "in an hour": a start time, counted from now.
    if (a === 'in' && nowMin !== undefined) {
      const wait = durationAt(w, i + 1)
      if (wait && nowMin + wait.value < 1440) {
        out.start_min = nowMin + wait.value
        i += wait.used
        continue
      }
    }

    const rep = repeatAt(w, i, today)
    if (rep) {
      out.recurrence = rep.value.rule
      repeatFrom = rep.value.from
      i += rep.used - 1
      continue
    }

    const time = timeAt(w, i)
    if (time) {
      out.start_min = time.value.start
      rangeLength = time.value.length
      i += time.used - 1
      continue
    }

    const d = dateAt(w, i + (a === 'on' ? 1 : 0), today, a === 'on')
    if (d) {
      out.scheduled_date = d.value
      i += d.used - (a === 'on' ? 0 : 1)
      continue
    }

    const est = durationAt(w, i)
    if (est) {
      length = est.value
      // "Gym for 1 hour": the "for" belongs to the duration, not the title.
      if (title.at(-1)?.toLowerCase() === 'for') title.pop()
      i += est.used - 1
      continue
    }

    title.push(word)
  }

  out.title = title.join(' ')
  out.estimate_min = length ?? rangeLength
  if (repeatFrom && !out.scheduled_date) out.scheduled_date = repeatFrom
  if (out.start_min !== null && !out.scheduled_date) out.scheduled_date = today
  if (out.recurrence && !out.scheduled_date && !out.due_date) out.scheduled_date = today
  return out
}
