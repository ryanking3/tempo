// Which timers to ring on this run of send-reminders. Kept free of Deno and
// network code so the app's unit tests can cover it.

export interface TimerRow {
  id: string
  user_id: string
  /** ISO time the timer ends. */
  ends_at: string
  title: string
  body: string
}

/**
 * How long after a timer ends the push goes out. A page that is still open
 * rings by itself and deletes the row in this time, so its owner is not
 * notified twice.
 */
export const GRACE_MS = 4_000
/** The function runs once a minute; each run rings what falls due before the next. */
export const WINDOW_MS = 60_000
/** A timer this long overdue was missed (the function was down); it is dropped, not rung late. */
export const STALE_MS = 5 * 60_000

export interface TimerPlan {
  /** Timers to ring, each after waiting `waitMs` from now. */
  ring: { row: TimerRow; waitMs: number }[]
  /** Timers too old to ring. */
  drop: TimerRow[]
}

export function planTimers(rows: TimerRow[], now: number): TimerPlan {
  const plan: TimerPlan = { ring: [], drop: [] }
  for (const row of rows) {
    const due = Date.parse(row.ends_at) + GRACE_MS
    if (Number.isNaN(due) || now - due > STALE_MS) plan.drop.push(row)
    else if (due - now < WINDOW_MS) plan.ring.push({ row, waitMs: Math.max(0, due - now) })
    // Anything later is left for a later run.
  }
  return plan
}
