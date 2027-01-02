import { create } from 'zustand'
import { nowMinutes, todayISO } from './dates'
import { DEFAULT_AVAILABILITY, planSessions, REVIEW_MIN, reviewDates } from './study'
import { nextFreeSlot } from './layout'
import { appendLog, LOG_TITLE, noteTitle } from './notes'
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
  type Exam,
  type Habit,
  type Note,
  type Project,
  type Routine,
  type Study,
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
  /** Timer length in minutes: the default, and the last one set on the dial. */
  focusMin: number
  /** The last few timer lengths used that are not one of the fixed buttons, newest first. */
  recentTimers: number[]
  /** The last few names given to timers with no task, newest first, offered again as suggestions. */
  recentLabels: string[]
  /** Break offered after a timer, as last chosen; 0 for none. */
  breakMin: number
  /** Rounds and breaks follow each other without asking, as last chosen. */
  repeatRounds: boolean
  /** The timer rings when it ends. */
  alarmSound: boolean
  /** A running timer is drawn as a block on the calendar. */
  timerBlocks: boolean
  /** Minutes of work a day can hold; planning more shows a warning. 0 turns the check off. */
  capacityMin: number
  /** Shows exams, study plans and spaced reviews. Off hides them; nothing is deleted. */
  studyMode: boolean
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
    recentTimers: [],
    recentLabels: [],
    breakMin: 0,
    repeatRounds: false,
    alarmSound: true,
    timerBlocks: true,
    studyMode: false,
    capacityMin: 8 * 60,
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
    for (const b of Object.values(p.data?.blocks ?? {})) b.habit_id ??= null
    for (const c of Object.values(p.data?.checks ?? {})) c.count ??= null
    for (const h of Object.values(p.data?.habits ?? {})) {
      h.duration_min ??= null
      h.target_count ??= null
    }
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

export function addBlock(
  fields: Omit<Block, 'id' | 'updated_at' | 'deleted' | 'habit_id'> & { habit_id?: string | null },
): Block {
  const block: Block = { ...base(), habit_id: null, ...fields }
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

/** Brings back a deleted task with the subtasks and time blocks deleted with it. */
export function restoreTask(id: string): void {
  const { data, patch } = useStore.getState()
  if (!data.tasks[id]?.deleted) return
  patch('tasks', id, { deleted: false })
  for (const t of Object.values(data.tasks)) if (t.deleted && t.parent_id === id) patch('tasks', t.id, { deleted: false })
  for (const b of Object.values(data.blocks)) if (b.deleted && b.task_id === id) patch('blocks', b.id, { deleted: false })
}

export function restoreNote(id: string): void {
  const { data, patch } = useStore.getState()
  if (data.notes[id]?.deleted) patch('notes', id, { deleted: false })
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
  const habit: Habit = {
    ...base(),
    name,
    routine_id,
    target_per_week,
    duration_min: null,
    target_count: null,
    sort: Date.now(),
    archived: false,
  }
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
    // A habit with a daily number is ticked by logging the whole number.
    const check: Check = { ...base(), habit_id, date, count: data.habits[habit_id]?.target_count ?? null }
    put('checks', check)
  }
}

/** Logs how far a habit with a daily number got on a day. Zero clears it. */
export function setCount(habit_id: string, date: string, count: number): void {
  const { data, put, patch, remove } = useStore.getState()
  const [first, ...extra] = live(data.checks).filter((c) => c.habit_id === habit_id && c.date === date)
  for (const c of extra) remove('checks', c.id)
  const n = Math.max(0, Math.round(count))
  if (!n) {
    if (first) remove('checks', first.id)
  } else if (first) {
    patch('checks', first.id, { count: n })
  } else {
    put('checks', { ...base(), habit_id, date, count: n })
  }
}

/** Length a habit's block starts with. */
export const habitMinutes = (h: Pick<Habit, 'duration_min'> | undefined): number => h?.duration_min ?? 30

/**
 * Gives a habit a time on a day, in the next free slot unless a start is
 * given. A habit already on that day is moved rather than added twice.
 */
export function blockHabit(habitId: string, date: string, startMin?: number): Block | null {
  const { data, patch } = useStore.getState()
  const habit = data.habits[habitId]
  if (!habit || habit.deleted) return null
  const duration = habitMinutes(habit)
  const dayBlocks = live(data.blocks).filter((b) => b.date === date)
  const existing = dayBlocks.find((b) => b.habit_id === habitId)
  if (existing) {
    if (startMin !== undefined) patch('blocks', existing.id, { start_min: startMin })
    return existing
  }
  const from = date === todayISO() ? nowMinutes() : 9 * 60
  const start = startMin ?? nextFreeSlot(dayBlocks, from, duration)
  return addBlock({ date, start_min: start, duration_min: duration, task_id: null, habit_id: habitId, label: '' })
}

export function deleteHabit(id: string): void {
  const { data, remove } = useStore.getState()
  remove('habits', id)
  for (const c of live(data.checks)) if (c.habit_id === id) remove('checks', c.id)
  for (const b of live(data.blocks)) if (b.habit_id === id) remove('blocks', b.id)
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

/** The note the learning log is kept in, if there is one. */
export const logNote = (notes: Record<string, Note>): Note | null =>
  live(notes).find((n) => noteTitle(n.body) === LOG_TITLE) ?? null

/** Saves something learned on `date` to the Learning log note, creating it the first time. */
export function logLearning(text: string, date: string): Note | null {
  if (!text.trim()) return null
  const { data, patch } = useStore.getState()
  const note = logNote(data.notes)
  if (!note) return addNote(appendLog('', date, text))
  patch('notes', note.id, { body: appendLog(note.body, date, text) })
  return note
}

// --- Study mode -------------------------------------------------------------

export function addExam(name: string, date: string): Exam {
  const { data, put } = useStore.getState()
  // A new exam starts with the area and study hours of the last one set up.
  const last = live(data.exams).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  // The first one gets a Study area, so its sessions do not pile up in the Inbox.
  const area = () =>
    (live(data.areas).find((a) => !a.archived && a.name.toLowerCase() === 'study') ?? addArea('Study')).id
  const exam: Exam = {
    ...base(),
    name,
    date,
    area_id: last ? last.area_id : area(),
    topics: [],
    availability: last?.availability ?? DEFAULT_AVAILABILITY,
    session_min: last?.session_min ?? 60,
    created_at: new Date().toISOString(),
  }
  put('exams', exam)
  return exam
}

export function addTopic(examId: string, name: string): void {
  const { data, patch } = useStore.getState()
  const exam = data.exams[examId]
  if (!exam) return
  patch('exams', examId, { topics: [...exam.topics, { id: uid(), name, weight: 2, confidence: 3 }] })
}

/** The study task a link points at, when both are live. */
const studyTask = (s: Study, data: Data): Task | null => {
  const t = data.tasks[s.task_id]
  return t && !t.deleted ? t : null
}

/** Removes an exam's sessions and reviews that are not done yet, from `today` on. */
function clearOpenSessions(examId: string, today: string, steps: 'sessions' | 'all'): void {
  const { data, remove } = useStore.getState()
  for (const s of live(data.studies)) {
    if (s.exam_id !== examId || (steps === 'sessions' && s.step !== 0)) continue
    const task = studyTask(s, data)
    if (task && (task.done || (task.scheduled_date ?? today) < today)) continue
    remove('studies', s.id)
    if (task) deleteTask(task.id)
  }
}

/**
 * Fills the days up to an exam with study tasks. Sessions already done are
 * kept; open ones from today on are replaced, so it can be run again after
 * changing topics or study hours. Returns how many were planned.
 */
export function generatePlan(examId: string, today = todayISO()): number {
  const exam = useStore.getState().data.exams[examId]
  if (!exam) return 0
  clearOpenSessions(examId, today, 'sessions')
  const { data, put } = useStore.getState()
  const taken: Record<string, number> = {}
  for (const s of live(data.studies)) {
    const task = studyTask(s, data)
    if (s.exam_id !== examId || s.step !== 0 || !task?.done || !task.scheduled_date) continue
    taken[task.scheduled_date] = (taken[task.scheduled_date] ?? 0) + (task.estimate_min ?? 0)
  }
  const names = new Map(exam.topics.map((t) => [t.id, t.name.trim()]))
  const sessions = planSessions(exam, today, taken)
  sessions.forEach((s, i) => {
    const task = addTask({
      title: `Study: ${names.get(s.topic_id)}`,
      area_id: exam.area_id,
      scheduled_date: s.date,
      estimate_min: s.minutes,
      sort: Date.now() + i,
    })
    put('studies', { ...base(), task_id: task.id, exam_id: examId, topic_id: s.topic_id, step: 0 })
  })
  return sessions.length
}

/** The study link of a planned session (not a review), if the task is one. */
export function sessionOf(taskId: string): Study | null {
  const { data } = useStore.getState()
  return live(data.studies).find((s) => s.task_id === taskId && s.step === 0) ?? null
}

/**
 * Schedules spaced reviews of a study session, counted from `today` and
 * stopping before the exam. A day that already has an open review of the same
 * topic is skipped. Returns how many were added.
 */
export function addReviews(taskId: string, today = todayISO()): number {
  const link = sessionOf(taskId)
  const { data, put } = useStore.getState()
  const task = data.tasks[taskId]
  if (!link || !task) return 0
  const exam = data.exams[link.exam_id]
  const open = new Set(
    live(data.studies)
      .filter((s) => s.exam_id === link.exam_id && s.topic_id === link.topic_id && s.step > 0)
      .map((s) => studyTask(s, data))
      .filter((t) => t && !t.done)
      .map((t) => t!.scheduled_date),
  )
  const title = `Review: ${task.title.replace(/^Study:\s*/, '')}`
  let added = 0
  reviewDates(today, exam && !exam.deleted ? exam.date : null).forEach((date, i) => {
    if (open.has(date)) return
    const review = addTask({
      title,
      area_id: task.area_id,
      scheduled_date: date,
      estimate_min: REVIEW_MIN,
      sort: Date.now() + i,
    })
    put('studies', { ...base(), task_id: review.id, exam_id: link.exam_id, topic_id: link.topic_id, step: i + 1 })
    added++
  })
  return added
}

/** Deletes an exam with its open sessions and reviews. Finished ones stay as plain tasks. */
export function deleteExam(id: string): void {
  clearOpenSessions(id, '0000-00-00', 'all')
  const { data, remove } = useStore.getState()
  for (const s of live(data.studies)) if (s.exam_id === id) remove('studies', s.id)
  remove('exams', id)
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
