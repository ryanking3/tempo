import { describe, expect, it } from 'vitest'
import { advanceCursor, isMissingTable, mergeRows, pickNewer } from '../merge'
import type { Base } from '../types'

const row = (id: string, updated_at: string, synced_at?: string): Base => ({
  id,
  updated_at,
  deleted: false,
  synced_at,
})

describe('pickNewer', () => {
  it('takes the remote row when there is no local one', () => {
    const remote = row('a', '2026-12-27T10:00:00Z')
    expect(pickNewer(undefined, remote)).toBe(remote)
  })

  it.each([
    ['newer remote wins', '2026-12-27T10:00:00.000Z', '2026-12-27T10:00:01+00:00', 'remote'],
    ['newer local wins', '2026-12-27T10:00:02.000Z', '2026-12-27T10:00:01+00:00', 'local'],
    ['a tie goes to remote', '2026-12-27T10:00:00.000Z', '2026-12-27T10:00:00+00:00', 'remote'],
  ])('%s', (_name, localAt, remoteAt, winner) => {
    const local = row('a', localAt)
    const remote = row('a', remoteAt)
    expect(pickNewer(local, remote)).toBe(winner === 'local' ? local : remote)
  })
})

describe('mergeRows', () => {
  it('returns the same table when nothing is newer', () => {
    const table = { a: row('a', '2026-12-27T10:00:05Z') }
    expect(mergeRows(table, [row('a', '2026-12-27T10:00:00Z')])).toBe(table)
  })

  it('adds and replaces rows without mutating the input', () => {
    const table = { a: row('a', '2026-12-27T10:00:00Z') }
    const newer = row('a', '2026-12-27T11:00:00Z')
    const added = row('b', '2026-12-27T09:00:00Z')
    const out = mergeRows(table, [newer, added])
    expect(out).toEqual({ a: newer, b: added })
    expect(table.a.updated_at).toBe('2026-12-27T10:00:00Z')
  })
})

describe('advanceCursor', () => {
  it('moves to the latest synced_at and never backwards', () => {
    const rows = [row('a', '', '2026-12-27T10:00:00+00:00'), row('b', '', '2026-12-27T12:00:00+00:00')]
    expect(advanceCursor(null, rows)).toBe('2026-12-27T12:00:00+00:00')
    expect(advanceCursor('2026-12-28T00:00:00+00:00', rows)).toBe('2026-12-28T00:00:00+00:00')
  })
})

describe('isMissingTable', () => {
  it.each([
    [{ code: 'PGRST205' }, true],
    [{ code: '42P01' }, true],
    // A column from a migration not applied yet.
    [{ code: 'PGRST204' }, true],
    [{ code: '42501' }, false],
    [{}, false],
    [null, false],
  ])('%j -> %s', (error, expected) => {
    expect(isMissingTable(error)).toBe(expected)
  })
})
