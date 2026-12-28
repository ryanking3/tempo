import type { RealtimeChannel } from '@supabase/supabase-js'
import { advanceCursor, isMissingTable, mergeRows } from './merge'
import { dirtyKey, seedIfEmpty, useStore } from './store'
import { supabase } from './supabase'
import { TABLES, type Base, type TableName } from './types'

const PAGE = 1000
const PUSH_CHUNK = 500

let userId: string | null = null
let channel: RealtimeChannel | null = null
let unsubscribe: (() => void) | null = null
let pushTimer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | null = null
let again = false
/** Tables the database does not have yet (a migration not applied). They are skipped, not fatal. */
const missing = new Set<TableName>()

const setStatus = (syncStatus: 'idle' | 'syncing' | 'offline' | 'error', syncError: string | null = null) =>
  useStore.setState({ syncStatus, syncError })

/**
 * Merges remote rows. Only a pull moves the cursor: a realtime event can arrive
 * ahead of rows written while this device was offline, and must not skip them.
 */
function applyRemote(table: TableName, rows: Base[], fromPull: boolean): void {
  if (!rows.length) return
  useStore.setState((s) => {
    const merged = mergeRows(s.data[table] as Record<string, Base>, rows)
    return {
      data: merged === s.data[table] ? s.data : { ...s.data, [table]: merged },
      cursors: fromPull
        ? { ...s.cursors, [table]: advanceCursor(s.cursors[table], rows) }
        : s.cursors,
    }
  })
}

async function pull(): Promise<void> {
  if (!supabase) return
  for (const table of TABLES) {
    for (;;) {
      const cursor = useStore.getState().cursors[table]
      let q = supabase.from(table).select('*').order('synced_at', { ascending: true }).limit(PAGE)
      if (cursor) q = q.gt('synced_at', cursor)
      const { data, error } = await q
      if (isMissingTable(error)) {
        missing.add(table)
        break
      }
      if (error) throw error
      applyRemote(table, (data ?? []) as Base[], true)
      if (!data || data.length < PAGE) break
    }
  }
}

async function push(): Promise<void> {
  if (!supabase || !userId) return
  const { dirty, data } = useStore.getState()
  if (!dirty.length) return
  const pushed: { key: string; updated_at: string }[] = []
  for (const table of TABLES) {
    const rows = Object.values(data[table] as Record<string, Base>).filter((r) =>
      dirty.includes(dirtyKey(table, r.id)),
    )
    // Rows for a table the database lacks stay queued until it exists.
    if (!rows.length || missing.has(table)) continue
    // Chunked so one request never stamps more rows with a single `synced_at`
    // than a pull page holds.
    for (let i = 0; i < rows.length; i += PUSH_CHUNK) {
      const chunk = rows.slice(i, i + PUSH_CHUNK)
      const payload = chunk.map(({ synced_at: _synced, ...row }) => ({ ...row, user_id: userId }))
      const { error } = await supabase.from(table).upsert(payload)
      if (isMissingTable(error)) {
        missing.add(table)
        break
      }
      if (error) throw error
      for (const r of chunk) pushed.push({ key: dirtyKey(table, r.id), updated_at: r.updated_at })
    }
  }
  // A row edited again while the request was in flight stays dirty.
  useStore.setState((s) => {
    const done = new Set(
      pushed
        .filter(({ key, updated_at }) => {
          const [table, id] = key.split(':') as [TableName, string]
          return s.data[table][id]?.updated_at === updated_at
        })
        .map((p) => p.key),
    )
    return { dirty: s.dirty.filter((k) => !done.has(k)) }
  })
}

/** Runs pull then push; calls made while one is running collapse into a single follow-up. */
export function syncNow(): Promise<void> {
  if (!supabase || !userId) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      if (!navigator.onLine) {
        setStatus('offline')
        return
      }
      setStatus('syncing')
      try {
        missing.clear()
        await pull()
        await push()
        if (missing.size) {
          // Everything else synced; say what is not, rather than failing the lot.
          setStatus('error', `Not syncing ${[...missing].join(', ')}: the database needs its latest migration.`)
        } else {
          setStatus('idle')
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)
        setStatus(navigator.onLine ? 'error' : 'offline', message)
        return
      }
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

const onWake = () => {
  if (document.visibilityState === 'visible') void syncNow()
}

export async function startSync(uid: string): Promise<void> {
  if (!supabase || userId === uid) return
  stopSync()
  userId = uid

  // Cached data from another account must never be pushed to this one.
  const { owner, reset } = useStore.getState()
  if (owner && owner !== uid) reset(uid)
  else if (!owner) useStore.setState({ owner: uid })

  let lastDirty = useStore.getState().dirty
  unsubscribe = useStore.subscribe((s) => {
    if (s.dirty !== lastDirty) {
      lastDirty = s.dirty
      if (s.dirty.length) {
        clearTimeout(pushTimer)
        pushTimer = setTimeout(() => void syncNow(), 400)
      }
    }
  })

  channel = supabase.channel('tempo-rows')
  for (const table of TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
      if (payload.new && 'id' in payload.new) applyRemote(table, [payload.new as Base], false)
    })
  }
  channel.subscribe()

  window.addEventListener('online', onWake)
  window.addEventListener('focus', onWake)
  document.addEventListener('visibilitychange', onWake)

  await syncNow()
  // Seed defaults only after a pull that reached the areas table, so they are never duplicated.
  const { syncStatus } = useStore.getState()
  if (syncStatus === 'idle' || (syncStatus === 'error' && missing.size > 0 && !missing.has('areas'))) seedIfEmpty()
}

export function stopSync(): void {
  userId = null
  clearTimeout(pushTimer)
  unsubscribe?.()
  unsubscribe = null
  if (channel && supabase) void supabase.removeChannel(channel)
  channel = null
  window.removeEventListener('online', onWake)
  window.removeEventListener('focus', onWake)
  document.removeEventListener('visibilitychange', onWake)
}
