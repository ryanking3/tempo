import { useMemo } from 'react'
import { Timeline } from '../components/Timeline'
import { addDays, weekStart } from '../lib/dates'

/** The week as a calendar: Monday to Sunday on one hour grid, untimed tasks above each day. */
export function WeekView({ date }: { date: string }) {
  const start = weekStart(date)
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start])
  return <Timeline dates={dates} />
}
