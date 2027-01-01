import { create } from 'zustand'
import { formatDuration } from './dates'
import { logFocus, useStore } from './store'
import { blockIsLive, closeBlock, openBlock, SPLIT_MS, stretchBlock, trimTo, type BlockLink } from './timerBlock'
import { undoable, useToast } from './undo'

const KEY = 'tempo:focus'
const MIN = 60_000

/** A timer that ended longer ago than this, with the app closed, is reported quietly instead of rung. */
export const MISSED_MS = 90_000
export const MAX_TIMER_MIN = 180

export interface Session extends BlockLink {
  id: string
  /** The task the time is logged on; null for a timer on its own. */
  taskId: string | null
  /** What the timer is for when there is no task. */
  label: string
  kind: 'focus' | 'break'
  /** Epoch milliseconds. Moved forward on resume, so paused time never counts. */
  startedAt: number
  durationMin: number
  /** Epoch milliseconds the timer was paused at; null while it runs. */
  pausedAt: number | null
  /** Length of a focus round, kept through breaks so the next round knows it. */
  focusMin: number
  /** Break after each focus round; 0 for none. */
  breakMin: number
  /** Rounds and breaks follow each other without asking. */
  repeat: boolean
  /** Focus round number, from 1. */
  round: number
}

export interface StartOptions {
  durationMin: number
  taskId?: string | null
  label?: string
  kind?: 'focus' | 'break'
  focusMin?: number
  breakMin?: number
  repeat?: boolean
  round?: number
  /** The block of the timer this one carries on from, to lengthen instead of adding another. */
  carry?: BlockLink
}

/** A timer that reached zero. */
export interface Done {
  session: Session
  /** Epoch milliseconds it ended. */
  at: number
  /** It ended while the app was closed; nothing rang. */
  missed: boolean
  /** The next round or break has already started, so there is nothing to answer. */
  auto: boolean
}

interface FocusState {
  session: Session | null
  done: Done | null
  start: (opts: StartOptions, now?: number) => void
  pause: (now?: number) => void
  resume: (now?: number) => void
  /** Adds minutes to the running timer. */
  extend: (minutes: number, now?: number) => void
  /** Ends the timer early, logging the whole minutes worked to its task. */
  stop: (now?: number) => void
  /** Call once the timer has run out: logs the time and reports it in `done`. */
  finish: (now?: number) => void
  dismiss: () => void
  /** From a finished timer: the same again for a few more minutes. */
  again: (minutes: number, now?: number) => void
  /** From a finished timer: the break, or the next round. */
  next: (now?: number) => void
}

const fill = (s: Partial<Session> & Pick<Session, 'startedAt' | 'durationMin'>): Session => ({
  id: s.id ?? crypto.randomUUID(),
  taskId: s.taskId ?? null,
  label: s.label ?? '',
  kind: s.kind ?? 'focus',
  startedAt: s.startedAt,
  durationMin: s.durationMin,
  pausedAt: s.pausedAt ?? null,
  focusMin: s.focusMin ?? s.durationMin,
  breakMin: s.breakMin ?? 0,
  repeat: s.repeat ?? false,
  round: s.round ?? 1,
  blockId: s.blockId ?? null,
  blockFrom: s.blockFrom ?? s.startedAt,
  blockOwn: s.blockOwn ?? false,
})

const load = (): Session | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
    // A session saved by an older version lacks the newer fields.
    return raw ? fill(raw) : null
  } catch {
    return null
  }
}

const save = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    // Without storage the session simply does not survive a reload.
  }
}

/** The moment the countdown is at: now, or where it was paused. */
const at = (s: Pick<Session, 'pausedAt'>, now: number): number => s.pausedAt ?? now

/** Whole minutes worked, capped at the session length. Paused time is left out. */
export const elapsedMin = (s: Pick<Session, 'startedAt' | 'durationMin' | 'pausedAt'>, now: number): number =>
  Math.max(0, Math.min(s.durationMin, Math.floor((at(s, now) - s.startedAt) / MIN)))

export const remainingMs = (s: Pick<Session, 'startedAt' | 'durationMin' | 'pausedAt'>, now: number): number =>
  s.startedAt + s.durationMin * MIN - at(s, now)

/** Epoch milliseconds the timer will ring, or null while it is paused. */
export const endsAt = (s: Session): number | null => (s.pausedAt === null ? s.startedAt + s.durationMin * MIN : null)

/** `mm:ss`, or `h:mm:ss` from an hour up. Counts a started second as a whole one. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(total % 60)}` : `${pad(m)}:${pad(total % 60)}`
}

/** What a timer is called: its task, its label, or its kind. */
export function timerName(s: Session, tasks: Record<string, { title: string } | undefined>): string {
  if (s.kind === 'break') return 'Break'
  return (s.taskId && tasks[s.taskId]?.title) || s.label.trim() || 'Timer'
}

/** The words for a finished timer, in the page and in the push notification. */
export function timerNote(s: Session, name: string): { title: string; body: string; tag: string } {
  const tag = `timer:${s.id}`
  if (s.kind === 'break') return { title: 'Break over', body: 'Back to it.', tag }
  const what = name === 'Timer' ? '' : ` · ${name}`
  return { title: 'Time’s up', body: `${s.durationMin} min${what}`, tag }
}

/** What follows a finished timer: a break after focus, the next round after a break. Null when nothing does. */
export function nextPhase(s: Session): StartOptions | null {
  const carry = { taskId: s.taskId, label: s.label, focusMin: s.focusMin, breakMin: s.breakMin, repeat: s.repeat }
  if (s.kind === 'focus') {
    return s.breakMin > 0 ? { ...carry, kind: 'break', durationMin: s.breakMin, round: s.round } : null
  }
  return { ...carry, kind: 'focus', durationMin: s.focusMin, round: s.round + 1 }
}

const logged = (s: Session, now: number) => {
  if (s.kind === 'focus' && s.taskId) logFocus(s.taskId, elapsedMin(s, now))
}

export const useFocus = create<FocusState>()((set, get) => {
  const begin = (opts: StartOptions, now: number) => {
    const { carry, ...rest } = opts
    const end = now + opts.durationMin * MIN
    let link: BlockLink = { blockId: null, blockFrom: now, blockOwn: false }
    if ((opts.kind ?? 'focus') === 'focus') {
      if (carry && blockIsLive(carry.blockId)) {
        link = carry
        stretchBlock(link, end)
      } else link = openBlock({ taskId: opts.taskId ?? null, label: opts.label ?? '' }, now, end)
    }
    const session = fill({ ...rest, ...link, startedAt: now, pausedAt: null, id: undefined })
    save(session)
    return session
  }
  const change = (next: Session) => {
    save(next)
    set({ session: next })
  }

  return {
    session: load(),
    done: null,

    start(opts, now = Date.now()) {
      get().stop(now)
      set({ session: begin(opts, now), done: null })
    },

    pause(now = Date.now()) {
      const { session } = get()
      if (session && session.pausedAt === null && remainingMs(session, now) > 0) change({ ...session, pausedAt: now })
    },

    resume(now = Date.now()) {
      const { session } = get()
      if (!session || session.pausedAt === null) return
      const end = now + remainingMs(session, now)
      let link: BlockLink = { blockId: session.blockId, blockFrom: session.blockFrom, blockOwn: session.blockOwn }
      if (session.kind === 'focus') {
        if (now - session.pausedAt > SPLIT_MS) {
          // A long pause is not part of the block: it ends where the pause began, and a new one starts here.
          closeBlock(link, session.pausedAt)
          link = openBlock(session, now, end)
        } else stretchBlock(link, end)
      }
      change({ ...session, ...link, startedAt: session.startedAt + (now - session.pausedAt), pausedAt: null })
    },

    extend(minutes, now = Date.now()) {
      const { session } = get()
      if (!session || remainingMs(session, now) <= 0) return
      // Never past the longest timer, counted from now.
      const room = Math.floor((MAX_TIMER_MIN * MIN - remainingMs(session, now)) / MIN)
      const add = Math.min(minutes, Math.max(0, room))
      if (add <= 0) return
      stretchBlock(session, now + remainingMs(session, now) + add * MIN)
      change({ ...session, durationMin: session.durationMin + add })
    },

    stop(now = Date.now()) {
      const { session } = get()
      if (!session) return
      logged(session, now)
      closeBlock(session, at(session, now))
      save(null)
      set({ session: null })
    },

    finish(now = Date.now()) {
      const { session } = get()
      if (!session || remainingMs(session, now) > 0) return
      const ended = session.startedAt + session.durationMin * MIN
      logged(session, ended)
      closeBlock(session, ended)
      const missed = now - ended > MISSED_MS
      const following = session.repeat && !missed ? nextPhase(session) : null
      set({
        // The next round counts from when this one ended, not from when the page got round to it.
        session: following ? begin(following, ended) : (save(null), null),
        done: { session, at: ended, missed, auto: following !== null },
      })
    },

    dismiss: () => set({ done: null }),

    again(minutes, now = Date.now()) {
      const { done } = get()
      if (!done) return
      const { taskId, label, kind, focusMin, breakMin, repeat, round, blockId, blockFrom, blockOwn } = done.session
      // Soon after it ended, the extra minutes lengthen the same block.
      const carry = now - done.at <= SPLIT_MS ? { blockId, blockFrom, blockOwn } : undefined
      get().start({ durationMin: minutes, taskId, label, kind, focusMin, breakMin, repeat, round, carry }, now)
    },

    next(now = Date.now()) {
      const { done } = get()
      const following = done && nextPhase(done.session)
      if (following) get().start(following, now)
    },
  }
})

/**
 * Stops the timer from a button. A block that was planned before the timer is
 * never shortened on its own, so when a good part of it is left the message
 * offers to end it where the timer did.
 */
export function stopTimer(now = Date.now()): void {
  const { session, stop } = useFocus.getState()
  if (!session) return
  stop(now)
  const left = session.kind === 'focus' ? trimTo(session, at(session, now)) : null
  const block = session.blockId ? useStore.getState().data.blocks[session.blockId] : undefined
  if (left === null || !block) return
  useToast.getState().show(`Stopped with ${formatDuration(block.duration_min - left)} of the block left`, undefined, {
    label: 'Trim block',
    run: () =>
      undoable(`Block trimmed to ${formatDuration(left)}`, () =>
        useStore.getState().patch('blocks', block.id, { duration_min: left }),
      ),
  })
}
