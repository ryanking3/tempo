import { supabase } from './supabase'

/**
 * Tells the server when the running timer ends, so `send-reminders` can push
 * "time's up" to the user's devices if this page is closed or asleep by then.
 * A page that rings by itself removes the row first. Not part of the sync
 * engine: one small row, written directly, and failures are ignored (the
 * timer still rings in the page).
 */

export interface TimerRow {
  id: string
  /** ISO time the timer ends. */
  ends_at: string
  title: string
  body: string
}

// One at a time, in the order asked for, so a removal never overtakes the write before it.
let queue: Promise<unknown> = Promise.resolve()
const run = (op: () => PromiseLike<unknown>) => {
  queue = queue.then(op).catch(() => {})
}

export function setServerTimer(row: TimerRow): void {
  if (supabase) run(() => supabase!.from('timers').upsert(row))
}

export function clearServerTimer(id: string): void {
  if (supabase) run(() => supabase!.from('timers').delete().eq('id', id))
}
