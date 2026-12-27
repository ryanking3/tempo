import { create } from 'zustand'
import { notify } from './notify'
import { logFocus, useStore } from './store'

const KEY = 'tempo:focus'

export interface Session {
  taskId: string
  /** Epoch milliseconds. */
  startedAt: number
  durationMin: number
}

interface FocusState {
  session: Session | null
  start: (taskId: string, durationMin: number) => void
  /** Ends the session, logging the whole minutes worked to the task. */
  stop: (now?: number) => void
}

const load = (): Session | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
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

/** Whole minutes worked, capped at the session length. */
export const elapsedMin = (s: Session, now: number): number =>
  Math.max(0, Math.min(s.durationMin, Math.floor((now - s.startedAt) / 60_000)))

export const remainingMs = (s: Session, now: number): number => s.startedAt + s.durationMin * 60_000 - now

export const useFocus = create<FocusState>()((set, get) => ({
  session: load(),

  start(taskId, durationMin) {
    get().stop()
    const session = { taskId, startedAt: Date.now(), durationMin }
    save(session)
    set({ session })
  },

  stop(now = Date.now()) {
    const { session } = get()
    if (!session) return
    logFocus(session.taskId, elapsedMin(session, now))
    save(null)
    set({ session: null })
    if (remainingMs(session, now) <= 0) {
      const title = useStore.getState().data.tasks[session.taskId]?.title ?? 'Task'
      void notify('Focus session done', `${session.durationMin} min on “${title}”. Take a break.`, 'focus')
    }
  },
}))
