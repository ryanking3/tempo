const pad = (n: number) => String(n).padStart(2, '0')

export const toISODate = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseISODate = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayISO = (): string => toISODate(new Date())

export const addDays = (iso: string, n: number): string => {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000)

/** 0 for Monday … 6 for Sunday. */
export const weekdayIndex = (iso: string): number => (parseISODate(iso).getDay() + 6) % 7

export const nowMinutes = (): number => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

export const formatTime = (min: number): string => {
  const m = ((min % 1440) + 1440) % 1440
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

export const formatDuration = (min: number): string => {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h && m) return `${h}h ${m}m`
  return h ? `${h}h` : `${m}m`
}

/** "Today", "Tomorrow", "Yesterday", or e.g. "Mon 4 Jan" ("Wed 5 Jan 2028" when far off). */
export const formatDay = (iso: string, today = todayISO()): string => {
  if (iso === today) return 'Today'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  if (iso === addDays(today, -1)) return 'Yesterday'
  // Most of a year away in another year, "5 Jan" alone would read as the nearer one.
  const far = iso.slice(0, 4) !== today.slice(0, 4) && Math.abs(daysBetween(today, iso)) > 300
  return parseISODate(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(far ? { year: 'numeric' as const } : {}),
  })
}

export const formatLongDay = (iso: string): string =>
  parseISODate(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

/** e.g. "Mon 28 Dec" — compact enough for a phone header. */
export const formatShortDate = (iso: string): string =>
  parseISODate(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = parseISODate(iso).getDay()
  return addDays(iso, -((dow + 6) % 7))
}

/** "This week", "Next week", "Last week", or e.g. "Week of 4 Jan". */
export function formatWeek(iso: string, today = todayISO()): string {
  const start = weekStart(iso)
  const current = weekStart(today)
  if (start === current) return 'This week'
  if (start === addDays(current, 7)) return 'Next week'
  if (start === addDays(current, -7)) return 'Last week'
  return `Week of ${parseISODate(start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
}
