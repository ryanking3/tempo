import { toISODate } from './dates'
import { addBlock, live, useStore } from './store'

const MIN = 60_000
const DAY_MIN = 24 * 60

/** A pause longer than this ends the timer's block; resuming starts a new one. */
export const SPLIT_MS = 10 * MIN
/** A timer's own block shorter than this is removed when the timer ends. */
export const KEEP_MS = 2 * MIN

/** A planned block is offered a trim only when at least this much of it is left unused. */
export const TRIM_MIN = 5

/** The calendar block a running timer is drawn as. */
export interface BlockLink {
  blockId: string | null
  /** Epoch milliseconds the timer's stretch of this block began. */
  blockFrom: number
  /** Made for the timer. A block that was already planned is only ever lengthened. */
  blockOwn: boolean
}

const minuteOf = (ms: number): number => {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

/** Minute of the day a stretch from `from` ends at `to`, never past midnight. */
const endMinute = (from: number, to: number): number =>
  Math.min(DAY_MIN, minuteOf(from) + Math.max(1, Math.round((to - from) / MIN)))

const find = (id: string | null) => {
  const b = id ? useStore.getState().data.blocks[id] : undefined
  return b && !b.deleted ? b : undefined
}

export const blockIsLive = (id: string | null): boolean => find(id) !== undefined

// A block that starts this minute would otherwise bring a "Starting now" reminder.
const muteReminder = (date: string, id: string, startMin: number) => {
  try {
    const fired = JSON.parse(localStorage.getItem('tempo:fired') ?? '[]') as string[]
    localStorage.setItem('tempo:fired', JSON.stringify([...fired, `${date}:block:${id}:${startMin}`]))
  } catch {
    // No storage: the reminder may show once.
  }
}

/**
 * Puts a timer on the calendar from `from` until `to`. A timer for a task that
 * already has a block covering `from` uses that block.
 */
export function openBlock(what: { taskId: string | null; label: string }, from: number, to: number): BlockLink {
  const { data, settings, patch } = useStore.getState()
  if (!settings.timerBlocks) return { blockId: null, blockFrom: from, blockOwn: false }
  const date = toISODate(new Date(from))
  const start = minuteOf(from)
  const end = endMinute(from, to)

  const planned = what.taskId
    ? live(data.blocks).find(
        (b) => b.task_id === what.taskId && b.date === date && b.start_min <= start && start < b.start_min + b.duration_min,
      )
    : undefined
  if (planned) {
    if (end > planned.start_min + planned.duration_min) patch('blocks', planned.id, { duration_min: end - planned.start_min })
    return { blockId: planned.id, blockFrom: from, blockOwn: false }
  }

  const block = addBlock({
    date,
    start_min: start,
    duration_min: end - start,
    task_id: what.taskId,
    label: what.taskId ? '' : what.label.trim() || 'Timer',
  })
  muteReminder(date, block.id, start)
  return { blockId: block.id, blockFrom: from, blockOwn: true }
}

/** Moves the block's end to `to`: the timer was given more time, or resumed after a pause. */
export function stretchBlock(link: BlockLink, to: number): void {
  const block = find(link.blockId)
  if (!block) return
  const duration = endMinute(link.blockFrom, to) - block.start_min
  const next = link.blockOwn ? Math.max(1, duration) : Math.max(block.duration_min, duration)
  if (next !== block.duration_min) useStore.getState().patch('blocks', block.id, { duration_min: next })
}

/** The timer's stretch ended at `to`. Its own block ends there too, or goes if it was too short to keep. */
export function closeBlock(link: BlockLink, to: number): void {
  if (!link.blockOwn || !find(link.blockId)) return
  if (to - link.blockFrom < KEEP_MS) useStore.getState().remove('blocks', link.blockId!)
  else stretchBlock(link, to)
}

/**
 * A timer on a block that was already planned stopped at `to`. Minutes the
 * block would be left with if it ended there too, or null when there is
 * little to cut. Never under five minutes, so the block stays easy to see.
 */
export function trimTo(link: BlockLink, to: number): number | null {
  const block = find(link.blockId)
  if (!block || link.blockOwn || block.date !== toISODate(new Date(to))) return null
  const left = Math.max(TRIM_MIN, minuteOf(to) - block.start_min)
  return block.duration_min - left >= TRIM_MIN ? left : null
}
