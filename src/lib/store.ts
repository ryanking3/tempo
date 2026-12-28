import { create } from 'zustand'
import { nowMinutes, todayISO } from './dates'
import { nextFreeSlot } from './layout'
import type { Parsed } from './parse'
import { nextDateAfter } from './recurrence'
import {
  AREA_COLORS,
  emptyData,
  TABLES,
  type Area,
  type Block,
  type Check,
  type Data,
  type Habit,
  type Note,
  type Project,
  type Routine,
  type TableName,
  type Tables,
  type Task,
} from './types'

const STORAGE_KEY = 'tempo:v1'

export interface Settings {
  jiraBaseUrl: string
  /** Area id the lists are filtered to, or null for all. */
  areaFilter: string | null
  /** Notifications for time blocks and the daily nudges, on this device. */
  reminders: boolean
  /** Minutes before a block starts to notify. */
  leadMin: number
  /** Minutes from midnight for the "plan your day" and "review your day" nudges. */
  morningMin: number
  eveningMin: number
  /** True when this device has a server push subscription (reminders arrive with the app closed). */
  pushActive: boolean
  /** Default focus session length in minutes. */
  focusMin: number
}

export type SyncStatus = 'local' | 'idle' | 'syncing' | 'offline' | 'error'

interface Persisted {
  data: Data
  /** `table:id` keys of rows changed locally and not yet pushed. */
  dirty: string[]
  cursors: Record<TableName, string | null>
  /** User id the cached data belongs to; null until someone signs in. */
  owner: string | null
  settings: Settings
}

interface State extends Persisted {
  syncStatus: SyncStatus
  syncError: string | null
  put: <T extends TableName>(table: T, row: Tables[T]) => void
  patch: <T extends TableName>(table: T, id: string, changes: Partial<Tables[T]>) => void
  remove: (table: TableName, id: string) => void
  setSettings: (s: Partial<Settings>) => void
  reset: (owner: string | null) => void
}

const emptyCursors = () =>
  Object.fromEntries(TABLES.map((t) => [t, null])) as Record<TableName, string | null>

const defaults = (): Persisted => ({
  data: emptyData(),
  dirty: [],
  cursors: emptyCursors(),
  owner: null,
  settings: {
    jiraBaseUrl: '',
    areaFilter: null,
    reminders: false,
    leadMin: 5,
    morningMin: 8 * 60,
    eveningMin: 18 * 60,
    pushActive: false,
    focusMin: 25,
  },
})

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults()
    const p = JSON.parse(raw) as Partial<Persisted>
    const d = defaults()
    // Rows saved before a column existed get its default.
    for (const t of Object.values(p.data?.tasks ?? {})) t.spent_min ??= 0
    return {
      data: { ...d.data, ...p.data },
      dirty: p.dirty ?? [],
      cursors: { ...d.cursors, ...p.cursors },
      owner: p.owner ?? null,
      settings: { ...d.settings, ...p.settings },
    }
  } catch {
    return defaults()
  }
}

export const dirtyKey = (table: TableName, id: string) => `${table}:${id}`

export const useStore = create<State>()((set, get) => ({
  ...load(),
  syncStatus: 'local',
  syncError: null,

  put(table, row) {
    const full = { ...row, updated_at: new Date().toISOString() }
    const key = dirtyKey(table, row.id)
    set((s) => ({
      data: { ...s.data, [table]: { ...s.data[table], [row.id]: full } },
      dirty: s.dirty.includes(key) ? s.dirty : [...s.dirty, key],
    }))
  },

  patch(table, id, changes) {
    const cur = get().data[table][id]
    if (cur) get().put(table, { ...cur, ...changes } as Tables[typeof table])
  },

  remove(table, id) {
    get().patch(table, id, { deleted: true })
  },

  setSettings(s) {
    set((st) => ({ settings: { ...st.settings, ...s } }))
  },

  reset(owner) {
    set({ ...defaults(), owner, settings: { ...get().settings, areaFilter: null } })
  },
}))

let saveTimer: ReturnType<typeof setTimeout> | undefined
const persist = () => {
  const { data, dirty, cursors, owner, settings } = useStore.getState()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ data, dirty, cursors, owner, settings }))
  } catch {
    // Storage full or unavailable: the in-memory state still works for this session.
  }
}
useStore.subscribe(() => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(persist, 200)
})
if (typeof window !== 'undefined') window.addEventListener('pagehide', persist)

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const uid = () => crypto.randomUUID()
const base = () => ({ id: uid(), updated_at: '', deleted: false })

export const live = <T extends { deleted: boolean }>(table: Record<string, T>): T[] =>
  Object.values(table).filter((r) => !r.deleted)

export function addArea(name: string): Area {
  const { data, put } = useStore.getState()
  const count = live(data.areas).length
  const area: Area = {
    ...base(),
    name,
    color: AREA_COLORS[count % AREA_COLORS.length],
    sort: Date.now(),
    archived: false,
  }
  put('areas', area)
  return area
}

export function addProject(area_id: string, name: string): Project {
  const project: Project = { ...base(), area_id, name, sort: Date.now(), archived: false }
  useStore.getState().put('projects', project)
  return project
}

export function addTask(fields: Partial<Task> & { title: string }): Task {
  const task: Task = {
    ...base(),
    notes: '',
    area_id: null,
    project_id: null,
    parent_id: null,
    done: false,
    done_at: null,
    due_date: null,
    scheduled_date: null,
    priority: 0,
    estimate_min: null,
    jira_key: null,
    jira_url: null,
    recurrence: null,
    sort: Date.now(),
    created_at: new Date().toISOString(),
    spent_min: 0,
    ...fields,
  }
  useStore.getState().put('tasks', task)
  return task
}

export function addBlock(fields: Omit<Block, 'id' | 'updated_at' | 'deleted'>): Block {
  const block: Block = { ...base(), ...fields }
  useStore.getState().put('blocks', block)
  return block
}

/** Creates a task from a parsed quick-capture line, with a time block if a time was given. */
export function capture(p: Parsed, fallback: Partial<Task> = {}): Task | null {
  if (!p.title) return null
  const task = addTask({
    ...fallback,
    title: p.title,
    area_id: p.area_id ?? fallback.area_id ?? null,
    scheduled_date: p.scheduled_date ?? fallback.scheduled_date ?? null,
    due_date: p.due_date,
    priority: p.priority,
    estimate_min: p.estimate_min,
    jira_key: p.jira_key,
    jira_url: p.jira_url,
    recurrence: p.recurrence,
  })
  if (p.start_min !== null && task.scheduled_date) {
    addBlock({
      date: task.scheduled_date,
      start_min: p.start_min,
      duration_min: p.estimate_min ?? 30,
      task_id: task.id,
      label: '',
    })
  }
  return task
}

/** Completes or reopens a task. Completing a recurring task creates its next occurrence. */
export function toggleTask(id: string, today = todayISO()): void {
  const { data, patch } = useStore.getState()
  const task = data.tasks[id]
  if (!task) return
  if (task.done) {
    patch('tasks', id, { done: false, done_at: null })
    return
  }
  patch('tasks', id, { done: true, done_at: new Date().toISOString() })
  if (task.recurrence) {
    const from = task.scheduled_date ?? task.due_date ?? today
    const next = nextDateAfter(from, task.recurrence, today)
    addTask({
      title: task.title,
      notes: task.notes,
      area_id: task.area_id,
      project_id: task.project_id,
      priority: task.priority,
      estimate_min: task.estimate_min,
      jira_key: task.jira_key,
      jira_url: task.jira_url,
      recurrence: task.recurrence,
      scheduled_date: task.scheduled_date ? next : null,
      due_date: task.due_date ? next : null,
    })
    // The completed copy stops recurring so reopening it cannot spawn duplicates.
    patch('tasks', id, { recurrence: null })
  }
}

/** Soft-deletes a task with its subtasks and time blocks. */
export function deleteTask(id: string): void {
  const { data, remove } = useStore.getState()
  remove('tasks', id)
  for (const t of live(data.tasks)) if (t.parent_id === id) remove('tasks', t.id)
  for (const b of live(data.blocks)) if (b.task_id === id) remove('blocks', b.id)
}

export function deleteArea(id: string): void {
  const { data, remove, patch, settings, setSettings } = useStore.getState()
  remove('areas', id)
  for (const p of live(data.projects)) if (p.area_id === id) remove('projects', p.id)
  for (const t of live(data.tasks)) {
    if (t.area_id === id) patch('tasks', t.id, { area_id: null, project_id: null })
  }
  if (settings.areaFilter === id) setSettings({ areaFilter: null })
}

export function deleteProject(id: string): void {
  const { data, remove, patch } = useStore.getState()
  remove('projects', id)
  for (const t of live(data.tasks)) if (t.project_id === id) patch('tasks', t.id, { project_id: null })
}

/** Puts a task on a day's timeline in the next free slot (after now when the day is today). */
export function blockTask(taskId: string, date: string, startMin?: number): Block | null {
  const { data, patch } = useStore.getState()
  const task = data.tasks[taskId]
  if (!task) return null
  const duration = task.estimate_min ?? 30
  const dayBlocks = live(data.blocks).filter((b) => b.date === date)
  const from = date === todayISO() ? nowMinutes() : 9 * 60
  const start = startMin ?? nextFreeSlot(dayBlocks, from, duration)
  if (task.scheduled_date !== date) patch('tasks', taskId, { scheduled_date: date })
  const existing = dayBlocks.find((b) => b.task_id === taskId)
  if (existing) {
    if (startMin !== undefined) patch('blocks', existing.id, { start_min: start })
    return existing
  }
  return addBlock({ date, start_min: start, duration_min: duration, task_id: taskId, label: '' })
}

/** Moves a task directly before or after another in manual order. */
export function reorderTask(id: string, targetId: string, after: boolean, ordered: Task[]): void {
  if (id === targetId) return
  const list = ordered.filter((t) => t.id !== id)
  const i = list.findIndex((t) => t.id === targetId)
  if (i === -1) return
  const prev = after ? list[i] : list[i - 1]
  const next = after ? list[i + 1] : list[i]
  const sort =
    prev && next ? (prev.sort + next.sort) / 2 : prev ? prev.sort + 1000 : next ? next.sort - 1000 : Date.now()
  useStore.getState().patch('tasks', id, { sort })
}

/** Plans a task for another day, taking its time block along at the same time of day. */
export function moveTaskToDay(taskId: string, date: string): void {
  const { data, patch } = useStore.getState()
  const task = data.tasks[taskId]
  if (!task || task.scheduled_date === date) return
  const from = task.scheduled_date
  patch('tasks', taskId, { scheduled_date: date })
  if (!from) return
  for (const b of live(data.blocks)) {
    if (b.task_id === taskId && b.date === from) patch('blocks', b.id, { date })
  }
}

/** Adds focus-timer minutes to a task. */
export function logFocus(taskId: string, minutes: number): void {
  const { data, patch } = useStore.getState()
  const task = data.tasks[taskId]
  if (task && minutes > 0) patch('tasks', taskId, { spent_min: (task.spent_min ?? 0) + minutes })
}

export function addRoutine(name: string): Routine {
  const routine: Routine = { ...base(), name, sort: Date.now(), archived: false }
  useStore.getState().put('routines', routine)
  return routine
}

export function addHabit(name: string, routine_id: string | null = null, target_per_week = 7): Habit {
  const habit: Habit = { ...base(), name, routine_id, target_per_week, sort: Date.now(), archived: false }
  useStore.getState().put('habits', habit)
  return habit
}

/** Ticks or unticks a habit for a day. */
export function toggleCheck(habit_id: string, date: string): void {
  const { data, put, remove } = useStore.getState()
  const existing = live(data.checks).filter((c) => c.habit_id === habit_id && c.date === date)
  if (existing.length) {
    // Two devices can each have created a row for the same day; clear them all.
    for (const c of existing) remove('checks', c.id)
  } else {
    const check: Check = { ...base(), habit_id, date }
    put('checks', check)
  }
}

export function deleteHabit(id: string): void {
  const { data, remove } = useStore.getState()
  remove('habits', id)
  for (const c of live(data.checks)) if (c.habit_id === id) remove('checks', c.id)
}

export function deleteRoutine(id: string): void {
  const { data, remove } = useStore.getState()
  remove('routines', id)
  for (const h of live(data.habits)) if (h.routine_id === id) deleteHabit(h.id)
}

export function addNote(body = ''): Note {
  const note: Note = { ...base(), body, created_at: new Date().toISOString() }
  useStore.getState().put('notes', note)
  return note
}

export function seedIfEmpty(): void {
  if (live(useStore.getState().data.areas).length === 0) {
    addArea('Work')
    addArea('Personal')
  }
}

export function exportJSON(): string {
  const { data } = useStore.getState()
  const out = Object.fromEntries(
    (Object.keys(data) as TableName[]).map((t) => [t, live(data[t] as Record<string, Tables[TableName]>)]),
  )
  return JSON.stringify({ exported_at: new Date().toISOString(), ...out }, null, 2)
}
