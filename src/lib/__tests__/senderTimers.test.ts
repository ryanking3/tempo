import { describe, expect, it } from 'vitest'
import { GRACE_MS, planTimers, type TimerRow } from '../../../supabase/functions/send-reminders/timers'

const NOW = Date.parse('2026-12-29T17:00:00Z')
const row = (id: string, offsetMs: number): TimerRow => ({
  id,
  user_id: 'u',
  ends_at: new Date(NOW + offsetMs).toISOString(),
  title: 'Time’s up',
  body: '25 min',
})

describe('planTimers', () => {
  it('rings what falls due before the next run, a few seconds after it ends', () => {
    const plan = planTimers([row('soon', 20_000), row('edge', 55_000), row('next-run', 57_000), row('later', 10 * 60_000)], NOW)
    expect(plan.ring.map((r) => [r.row.id, r.waitMs])).toEqual([
      ['soon', 20_000 + GRACE_MS],
      ['edge', 55_000 + GRACE_MS],
    ])
    expect(plan.drop).toEqual([])
  })

  it('rings a timer that ended a moment ago straight away', () => {
    const plan = planTimers([row('just', -30_000)], NOW)
    expect(plan.ring).toEqual([{ row: row('just', -30_000), waitMs: 0 }])
  })

  it('drops timers that are long overdue or unreadable instead of ringing late', () => {
    const bad = { ...row('bad', 0), ends_at: 'nonsense' }
    const plan = planTimers([row('old', -10 * 60_000), bad], NOW)
    expect(plan.ring).toEqual([])
    expect(plan.drop.map((r) => r.id)).toEqual(['old', 'bad'])
  })

  it('never leaves a timer for a run that would find it stale', () => {
    // Left for the next run (60 s on), it must still be ringable then.
    const left = planTimers([row('t', 57_000)], NOW)
    expect(left.ring).toEqual([])
    expect(planTimers([row('t', 57_000)], NOW + 60_000).ring).toHaveLength(1)
  })
})
