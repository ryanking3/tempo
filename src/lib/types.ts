/** Fields every synced row carries. `user_id` and `synced_at` are set by the server. */
export interface Base {
  id: string
  updated_at: string
  deleted: boolean
  user_id?: string
  synced_at?: string
}

export interface Area extends Base {
  name: string
  color: string
  sort: number
  archived: boolean
}

export interface Project extends Base {
  area_id: string
  name: string
  sort: number
  archived: boolean
}

export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly'

export interface Task extends Base {
  title: string
  notes: string
  area_id: string | null
  project_id: string | null
  parent_id: string | null
  done: boolean
  done_at: string | null
  /** Local calendar dates, `YYYY-MM-DD`. */
  due_date: string | null
  scheduled_date: string | null
  /** 0 none, 1 low, 2 medium, 3 high. */
  priority: number
  estimate_min: number | null
  jira_key: string | null
  jira_url: string | null
  recurrence: Recurrence | null
  sort: number
  created_at: string
  /** Minutes logged by the focus timer. */
  spent_min: number
}

export interface Block extends Base {
  date: string
  /** Minutes from local midnight. */
  start_min: number
  duration_min: number
  task_id: string | null
  label: string
}

/** A named checklist that resets every day (morning, evening…). Its items are habits. */
export interface Routine extends Base {
  name: string
  sort: number
  archived: boolean
}

/** Something to tick off on a day: a standalone habit, or an item of a routine. */
export interface Habit extends Base {
  name: string
  routine_id: string | null
  /** Days per week to count as on track; 7 means every day. */
  target_per_week: number
  sort: number
  archived: boolean
}

/** One habit ticked on one day. Unticking soft-deletes the row. */
export interface Check extends Base {
  habit_id: string
  date: string
}

/** Free text, separate from tasks. Its first line is shown as the title. */
export interface Note extends Base {
  body: string
  created_at: string
}

export interface Tables {
  areas: Area
  projects: Project
  tasks: Task
  blocks: Block
  routines: Routine
  habits: Habit
  checks: Check
  notes: Note
}

export type TableName = keyof Tables

/** Push order: parents before children. */
export const TABLES: TableName[] = ['areas', 'projects', 'tasks', 'blocks', 'routines', 'habits', 'checks', 'notes']

export type Data = { [K in TableName]: Record<string, Tables[K]> }

export const emptyData = (): Data =>
  ({ areas: {}, projects: {}, tasks: {}, blocks: {}, routines: {}, habits: {}, checks: {}, notes: {} })

export const AREA_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#a855f7',
  '#ec4899',
  '#64748b',
]
