import { useState, type ReactNode } from 'react'
import { formatDay, formatDuration, formatTime } from '../lib/dates'
import { toggleTask, useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { jiraHref, useToday, useUi } from '../lib/ui'
import { completeTask } from '../lib/complete'
import { Icon } from './Icon'

export const TASK_DRAG_TYPE = 'text/tempo-task'

const PRIORITY_COLOR = ['', 'text-sky-500', 'text-amber-500', 'text-red-500']

interface Props {
  task: Task
  /** Hide the scheduled-day chip when the list is already for that day. */
  hideDate?: string
  /** Start of the task's time block (minutes from midnight), shown as a chip. */
  startMin?: number
  /** End of its time block; with it the row shows the whole slot. */
  endMin?: number
  actions?: ReactNode
  /** Extra controls on their own line under the task (used where they need room, e.g. filing in the Inbox). */
  below?: ReactNode
  /** Hide the area chip where the list is already grouped by area. */
  hideArea?: boolean
  /** Test id for the row, where a list needs to be told apart from the day's tasks. */
  testId?: string
  /** Makes the row a drop target for manual ordering: called with the dragged task's id. */
  onReorder?: (draggedId: string, after: boolean) => void
}

export function TaskRow({ task, hideDate, startMin, endMin, actions, below, hideArea, testId = 'task-row', onReorder }: Props) {
  const [dropSide, setDropSide] = useState<'before' | 'after' | null>(null)
  /** The title being typed while renaming in place, or null when not renaming. */
  const [renaming, setRenaming] = useState<string | null>(null)
  const patch = useStore((s) => s.patch)
  const commitRename = () => {
    const title = renaming?.trim()
    // An empty title keeps the old one.
    if (title && title !== task.title) patch('tasks', task.id, { title })
    setRenaming(null)
  }
  const area = useStore((s) => (task.area_id ? s.data.areas[task.area_id] : undefined))
  const project = useStore((s) => (task.project_id ? s.data.projects[task.project_id] : undefined))
  const jiraBase = useStore((s) => s.settings.jiraBaseUrl)
  const editTask = useUi((s) => s.editTask)
  const today = useToday()
  const href = jiraHref(task, jiraBase)
  const overdue = !task.done && task.due_date !== null && task.due_date < today

  return (
    <div
      className={`group flex items-start gap-2 border-b border-zinc-100 px-3 py-2.5 last:border-b-0 dark:border-zinc-800 ${
        dropSide === 'before' ? 'shadow-[inset_0_2px_0_0_#6366f1]' : dropSide === 'after' ? 'shadow-[inset_0_-2px_0_0_#6366f1]' : ''
      }`}
      onDragOver={(e) => {
        if (!onReorder || !e.dataTransfer.types.includes(TASK_DRAG_TYPE)) return
        e.preventDefault()
        const rect = e.currentTarget.getBoundingClientRect()
        setDropSide(e.clientY > rect.top + rect.height / 2 ? 'after' : 'before')
      }}
      onDragLeave={() => setDropSide(null)}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
        const side = dropSide
        setDropSide(null)
        if (!onReorder || !id || !side) return
        e.preventDefault()
        onReorder(id, side === 'after')
      }}
      // Not draggable while renaming, so the text can be selected with the mouse.
      draggable={!task.done && renaming === null}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      data-testid={testId}
    >
      {/* The padding makes the tap target 40px while the circle stays 20px. */}
      <button
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onClick={() =>
          task.done ? toggleTask(task.id) : completeTask(task.id)
        }
        className="group/check -m-2.5 shrink-0 cursor-pointer p-2.5"
      >
        <span
          className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
            task.done
              ? 'border-indigo-500 bg-indigo-500 text-white'
              : 'border-zinc-300 text-transparent group-hover/check:text-zinc-400 dark:border-zinc-600'
          }`}
          style={!task.done && area ? { borderColor: area.color } : undefined}
        >
          <Icon name="check" size={12} />
        </span>
      </button>

      <div className="min-w-0 flex-1">
      {renaming !== null ? (
        <input
          className="input-quiet -mx-2 -my-1"
          value={renaming}
          onChange={(e) => setRenaming(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            if (e.key === 'Escape') setRenaming(null)
          }}
          aria-label="Task title"
          autoFocus
        />
      ) : (
        <button
          className="block w-full cursor-text text-left"
          onClick={() => setRenaming(task.title)}
          title="Click to rename"
        >
          <div className={`text-sm break-words ${task.done ? 'text-zinc-400 line-through' : ''}`}>
            {task.priority > 0 && (
              <span className={`mr-1 font-bold ${PRIORITY_COLOR[task.priority]}`} title="Priority">
                {'!'.repeat(task.priority)}
              </span>
            )}
            {task.title}
          </div>
        </button>
      )}
        <div className="mt-1 flex cursor-pointer flex-wrap gap-1 empty:hidden" onClick={() => editTask(task.id)}>
          {startMin !== undefined && (
            <span className="chip bg-indigo-50 text-indigo-700 tabular-nums dark:bg-indigo-950 dark:text-indigo-300" title="On the timeline">
              <Icon name="clock" size={11} />
              {formatTime(startMin)}
              {endMin !== undefined && `–${formatTime(endMin)}`}
            </span>
          )}
          {area && !hideArea && (
            <span className="chip">
              <span className="h-2 w-2 rounded-full" style={{ background: area.color }} />
              {area.name}
              {project ? ` / ${project.name}` : ''}
            </span>
          )}
          {task.scheduled_date && task.scheduled_date !== hideDate && (
            <span className="chip">{formatDay(task.scheduled_date, today)}</span>
          )}
          {task.due_date && (
            <span className={`chip ${overdue ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : ''}`}>
              Due {formatDay(task.due_date, today)}
            </span>
          )}
          {task.estimate_min && <span className="chip">{formatDuration(task.estimate_min)}</span>}
          {(task.spent_min ?? 0) > 0 && <span className="chip">⏱ {formatDuration(task.spent_min)}</span>}
          {task.recurrence && <span className="chip">↻ {task.recurrence}</span>}
          {task.jira_key &&
            (href ? (
              <a
                className="chip text-indigo-600 underline dark:text-indigo-300"
                href={href}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                {task.jira_key}
              </a>
            ) : (
              <span className="chip">{task.jira_key}</span>
            ))}
        </div>
      {below && <div className="mt-2 flex flex-wrap gap-1.5">{below}</div>}
      </div>

      <div className="flex shrink-0 items-center">
        {actions}
        <button
          className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          onClick={() => editTask(task.id)}
          aria-label={`Details for ${task.title}`}
          title="Notes, dates and more"
        >
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  )
}
