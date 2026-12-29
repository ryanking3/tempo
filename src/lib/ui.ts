import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { nowMinutes, todayISO } from './dates'
import { nextFreeSlot } from './layout'
import { habitMinutes, live, useStore } from './store'
import type { Area, Task } from './types'

/** An existing block by id, or where a new one would go (optionally for a task). */
export type BlockDraft =
  | { id: string }
  | { date: string; start_min: number; duration_min: number; task_id?: string; habit_id?: string }

/** Fields to start a new task with, and optionally the time to block for it. */
export type NewTask = Partial<Task> & { slot?: { start_min: number; duration_min: number } }

export type View = 'today' | 'inbox' | 'upcoming' | 'exams' | 'notes' | 'habits' | 'areas' | 'settings'

interface UiState {
  view: View
  /** Day shown in the Today view. Null follows the current date. */
  date: string | null
  editingTaskId: string | null
  /** Whether the Today screen shows one day or the week around it. */
  mode: 'day' | 'week'
  setMode: (m: 'day' | 'week') => void
  planning: boolean
  reviewing: boolean
  /** Text in the quick-capture box; shared so other parts of the UI can fill it. */
  draft: string
  /** The block being scheduled from outside the timeline (a task's clock button, Plan day). */
  scheduling: BlockDraft | null
  /** A new task being filled in on the full form; nothing exists until it is added. */
  creating: NewTask | null
  /** The timer sheet: open to set a timer (optionally for a task) or to watch the running one. */
  timing: { taskId?: string } | null
  setTiming: (t: { taskId?: string } | null) => void
  searching: boolean
  setSearching: (s: boolean) => void
  /** The note to show when the Notes screen is opened from elsewhere. */
  noteId: string | null
  openNote: (id: string | null) => void
  setCreating: (t: NewTask | null) => void
  setScheduling: (b: BlockDraft | null) => void
  setDraft: (d: string) => void
  setView: (v: View) => void
  setDate: (d: string | null) => void
  editTask: (id: string | null) => void
  setPlanning: (p: boolean) => void
  setReviewing: (r: boolean) => void
}

export const useUi = create<UiState>()((set) => ({
  view: 'today',
  date: null,
  editingTaskId: null,
  mode: 'day',
  setMode: (mode) => set({ mode }),
  planning: false,
  reviewing: false,
  draft: '',
  scheduling: null,
  creating: null,
  timing: null,
  setTiming: (timing) => set({ timing }),
  searching: false,
  setSearching: (searching) => set({ searching }),
  noteId: null,
  openNote: (noteId) => set(noteId ? { noteId, view: 'notes' } : { noteId }),
  setCreating: (creating) => set({ creating }),
  setScheduling: (scheduling) => set({ scheduling }),
  setDraft: (draft) => set({ draft }),
  setView: (view) => set({ view }),
  setDate: (date) => set({ date }),
  editTask: (editingTaskId) => set({ editingTaskId }),
  setPlanning: (planning) => set({ planning }),
  setReviewing: (reviewing) => set({ reviewing }),
}))

/** Current local date, re-evaluated every minute so the app rolls over at midnight. */
export function useToday(): string {
  const [today, setToday] = useState(todayISO)
  useEffect(() => {
    const t = setInterval(() => setToday(todayISO()), 60_000)
    return () => clearInterval(t)
  }, [])
  return today
}

export function useNowMinutes(): number {
  const [now, setNow] = useState(nowMinutes)
  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30_000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function useAreas(): Area[] {
  const areas = useStore((s) => s.data.areas)
  return useMemo(
    () =>
      live(areas)
        .filter((a) => !a.archived)
        .sort((a, b) => a.sort - b.sort),
    [areas],
  )
}

/** Live top-level tasks (subtasks excluded), limited to the active area filter. */
export function useTasks(opts: { ignoreFilter?: boolean } = {}): Task[] {
  const tasks = useStore((s) => s.data.tasks)
  const filter = useStore((s) => s.settings.areaFilter)
  const active = opts.ignoreFilter ? null : filter
  return useMemo(
    () =>
      live(tasks)
        .filter((t) => !t.parent_id && (!active || t.area_id === active))
        .sort((a, b) => b.priority - a.priority || a.sort - b.sort),
    [tasks, active],
  )
}

export function jiraHref(task: Pick<Task, 'jira_key' | 'jira_url'>, baseUrl: string): string | null {
  if (task.jira_url) return task.jira_url
  if (task.jira_key && baseUrl) return `${baseUrl.replace(/\/+$/, '')}/browse/${task.jira_key}`
  return null
}

const JIRA_URL = /^https?:\/\/\S+\/browse\/([A-Z][A-Z0-9]{1,9}-\d+)/

/** Accepts a ticket key or a browse URL. */
export function parseJiraInput(value: string): Pick<Task, 'jira_key' | 'jira_url'> {
  const v = value.trim()
  if (!v) return { jira_key: null, jira_url: null }
  const m = JIRA_URL.exec(v)
  if (m) return { jira_key: m[1], jira_url: v }
  return { jira_key: v.toUpperCase(), jira_url: null }
}

/**
 * Opens the time picker for a task on a day. The next free slot is only the
 * suggestion; nothing is placed until it is saved.
 */
export function scheduleTask(taskId: string, date: string): void {
  const { data } = useStore.getState()
  const task = data.tasks[taskId]
  if (!task) return
  const day = live(data.blocks).filter((b) => b.date === date)
  const existing = day.find((b) => b.task_id === taskId)
  const duration = task.estimate_min ?? 30
  const from = date === todayISO() ? nowMinutes() : 9 * 60
  useUi.getState().setScheduling(
    existing
      ? { id: existing.id }
      : { date, start_min: nextFreeSlot(day, from, duration), duration_min: duration, task_id: taskId },
  )
}

/** Drag-and-drop type for a habit being dragged onto the timeline. */
export const HABIT_DRAG_TYPE = 'application/x-tempo-habit'

/** Opens the time picker for a habit on a day, on its block if it has one. */
export function scheduleHabit(habitId: string, date: string): void {
  const { data } = useStore.getState()
  const habit = data.habits[habitId]
  if (!habit) return
  const day = live(data.blocks).filter((b) => b.date === date)
  const existing = day.find((b) => b.habit_id === habitId)
  const duration = habitMinutes(habit)
  const from = date === todayISO() ? nowMinutes() : 9 * 60
  useUi.getState().setScheduling(
    existing
      ? { id: existing.id }
      : { date, start_min: nextFreeSlot(day, from, duration), duration_min: duration, habit_id: habitId },
  )
}
