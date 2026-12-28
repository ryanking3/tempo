import { create } from 'zustand'
import { useStore } from './store'
import { TABLES, type Base } from './types'

export interface Toast {
  id: number
  message: string
  undo?: () => void
  /** A follow-up the message offers, such as scheduling reviews. */
  action?: ToastAction
}

export interface ToastAction {
  label: string
  run: () => void
}

interface ToastState {
  toast: Toast | null
  show: (message: string, undo?: () => void, action?: ToastAction) => void
  dismiss: () => void
}

let nextId = 1

export const useToast = create<ToastState>()((set) => ({
  toast: null,
  show: (message, undo, action) => set({ toast: { id: nextId++, message, undo, action } }),
  dismiss: () => set({ toast: null }),
}))

/**
 * Runs a change and offers to undo it. Undo puts back every row the change
 * touched and removes the rows it created, as new writes, so it syncs like any
 * other edit.
 */
export function undoable(message: string | (() => string), change: () => void, action?: ToastAction): void {
  const before = useStore.getState().data
  change()
  const after = useStore.getState().data

  const undo = () => {
    const { put, remove } = useStore.getState()
    for (const table of TABLES) {
      const was = before[table] as Record<string, Base>
      const now = after[table] as Record<string, Base>
      for (const id of Object.keys(now)) {
        if (now[id] === was[id]) continue
        if (was[id]) put(table, was[id] as never)
        else remove(table, id)
      }
    }
  }
  // A function is called after the change, so the message can say what it did.
  useToast.getState().show(typeof message === 'function' ? message() : message, undo, action)
}
