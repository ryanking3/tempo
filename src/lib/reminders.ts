import { formatTime } from './dates'
import type { Block, Habit, Task } from './types'

export interface Reminder {
  /** Stable per day, so each reminder fires once. */
  key: string
  title: string
  body: string
}

interface Input {
  blocks: Block[]
  tasks: Record<string, Task>
  /** For the names of habits that have a time block. */
  habits?: Record<string, Habit>
  date: string
  nowMin: number
  leadMin: number
  morningMin: number
  eveningMin: number
  fired: ReadonlySet<string>
}

/** How long after its time a daily nudge may still fire (app opened late). */
const NUDGE_WINDOW = 30

/** Reminders that should be shown now and have not fired yet today. */
export function dueReminders(i: Input): Reminder[] {
  const out: Reminder[] = []
  for (const b of i.blocks) {
    if (b.deleted || b.date !== i.date) continue
    const task = b.task_id ? i.tasks[b.task_id] : undefined
    if (b.task_id && (!task || task.deleted || task.done)) continue
    // From `leadMin` before the start until the minute it starts.
    if (i.nowMin < b.start_min - i.leadMin || i.nowMin > b.start_min) continue
    // The start time is part of the key, so a block that is moved reminds again.
    const key = `${i.date}:block:${b.id}:${b.start_min}`
    if (i.fired.has(key)) continue
    const habit = b.habit_id ? i.habits?.[b.habit_id] : undefined
    if (b.habit_id && (!habit || habit.deleted)) continue
    const name = task?.title ?? habit?.name ?? (b.label || 'Time block')
    const mins = b.start_min - i.nowMin
    out.push({ key, title: name, body: mins > 0 ? `Starts at ${formatTime(b.start_min)} (in ${mins} min)` : 'Starting now' })
  }
  const nudge = (id: string, at: number, title: string, body: string) => {
    const key = `${i.date}:${id}`
    if (i.nowMin >= at && i.nowMin < at + NUDGE_WINDOW && !i.fired.has(key)) out.push({ key, title, body })
  }
  nudge('morning', i.morningMin, 'Plan your day', 'Pick what you are doing today and block the time.')
  nudge('evening', i.eveningMin, 'Review your day', 'Close out today and roll over what is left.')
  return out
}
