import type { Base } from './types'

const ts = (s: string | undefined) => (s ? Date.parse(s) : 0)

/** Last write wins on `updated_at`; a tie goes to the remote row. */
export function pickNewer<T extends Base>(local: T | undefined, remote: T): T {
  if (!local) return remote
  return ts(remote.updated_at) >= ts(local.updated_at) ? remote : local
}

/** Merges remote rows into a table. Returns the same object when nothing changed. */
export function mergeRows<T extends Base>(table: Record<string, T>, remote: T[]): Record<string, T> {
  let next = table
  for (const row of remote) {
    const winner = pickNewer(table[row.id], row)
    if (winner !== table[row.id]) {
      if (next === table) next = { ...table }
      next[row.id] = winner
    }
  }
  return next
}

/** Latest `synced_at` among rows, or the previous cursor. */
export function advanceCursor(prev: string | null, rows: Base[]): string | null {
  let best = prev
  for (const r of rows) {
    if (r.synced_at && (!best || ts(r.synced_at) > ts(best))) best = r.synced_at
  }
  return best
}

/**
 * PostgREST and Postgres codes for "no such table" or "no such column": a
 * migration not applied yet. The table's rows stay queued until it is.
 */
export const isMissingTable = (error: { code?: string } | null): boolean =>
  error?.code === 'PGRST205' || error?.code === '42P01' || error?.code === 'PGRST204'
